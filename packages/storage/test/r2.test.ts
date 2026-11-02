import { Readable } from "node:stream";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CopyObjectCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  ListPartsCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { mockClient } from "aws-sdk-client-mock";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PUBLIC_CACHE_CONTROL } from "../src/adapter";
import {
  attachmentDisposition,
  createR2Adapter,
  forcesAttachment,
  resetR2CredentialsCache,
} from "../src/r2";

const s3 = mockClient(S3Client);
const ssm = mockClient(SSMClient);

const adapter = (location: "r2-public" | "r2-trash" = "r2-public") =>
  createR2Adapter({
    location,
    accountId: "acc123",
    bucket: location === "r2-public" ? "cd-public" : "cd-trash",
    publicBaseUrl: location === "r2-public" ? "https://pub-abc.r2.dev/" : undefined,
    credentialsParam: "/cd/r2-credentials",
  });

beforeAll(() => {
  vi.stubEnv("R2_PUBLIC_BUCKET", "cd-public");
  vi.stubEnv("R2_TRASH_BUCKET", "cd-trash");
});
afterAll(() => vi.unstubAllEnvs());

beforeEach(() => {
  s3.reset();
  ssm.reset();
  resetR2CredentialsCache();
  ssm.on(GetParameterCommand).resolves({
    Parameter: { Value: JSON.stringify({ accessKeyId: "AKID", secretAccessKey: "SECRET" }) },
  });
});

describe("attachmentDisposition", () => {
  it("mã hoá tên tiếng Việt theo RFC 5987", () => {
    expect(attachmentDisposition("Báo cáo (1).pdf")).toBe(
      "attachment; filename*=UTF-8''B%C3%A1o%20c%C3%A1o%20%281%29.pdf",
    );
  });
});

describe("forcesAttachment", () => {
  it("HTML/SVG/JS luôn tải về, ảnh thì không", () => {
    expect(forcesAttachment("text/html; charset=utf-8")).toBe(true);
    expect(forcesAttachment("image/svg+xml")).toBe(true);
    expect(forcesAttachment("application/javascript")).toBe(true);
    expect(forcesAttachment("image/png")).toBe(false);
  });
});

describe("presigned URL", () => {
  it("presignPut trỏ tới endpoint R2, ký Content-Type, không kèm checksum", async () => {
    const url = new URL(
      await adapter().presignPut("f/n1/a.png", { contentType: "image/png", expiresIn: 3600 }),
    );
    expect(url.hostname).toMatch(/acc123\.r2\.cloudflarestorage\.com$/);
    expect(url.pathname).toContain("f/n1/a.png");
    expect(url.searchParams.get("X-Amz-Credential")).toMatch(/^AKID\/\d{8}\/auto\/s3\//);
    expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toContain("content-type");
    expect(url.search.toLowerCase()).not.toContain("checksum");
  });

  it("bucket công khai ký Cache-Control để CDN không giữ tệp đã gỡ; bucket trash thì không", async () => {
    const pub = new URL(
      await adapter().presignPut("f/n1/a.png", { contentType: "image/png", expiresIn: 60 }),
    );
    expect(pub.searchParams.get("X-Amz-SignedHeaders")).toContain("cache-control");
    const trash = new URL(
      await adapter("r2-trash").presignPut("f/n1/a.png", {
        contentType: "image/png",
        expiresIn: 60,
      }),
    );
    expect(trash.searchParams.get("X-Amz-SignedHeaders")).not.toContain("cache-control");
  });

  it("multipart vào bucket công khai cũng gắn Cache-Control", async () => {
    s3.on(CreateMultipartUploadCommand).resolves({ UploadId: "u1" });
    await adapter().createMultipart("f/n1/big.bin", "application/octet-stream");
    expect(s3.commandCalls(CreateMultipartUploadCommand)[0]!.args[0].input.CacheControl).toBe(
      PUBLIC_CACHE_CONTROL,
    );
  });

  it("presignPut ký thêm Content-Disposition khi có", async () => {
    const url = new URL(
      await adapter().presignPut("f/n1/x.html", {
        contentType: "text/html",
        contentDisposition: "attachment",
        expiresIn: 60,
      }),
    );
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toContain("content-disposition");
  });

  it("presignGet có response-content-disposition khi truyền downloadName", async () => {
    const url = new URL(
      await adapter().presignGet("f/n1/a.png", { expiresIn: 300, downloadName: "Ảnh.png" }),
    );
    expect(url.searchParams.get("response-content-disposition")).toBe(
      attachmentDisposition("Ảnh.png"),
    );
  });

  it("đọc khoá SSM một lần cho nhiều lần ký", async () => {
    const a = adapter();
    await a.presignGet("k1", { expiresIn: 60 });
    await a.presignGet("k2", { expiresIn: 60 });
    expect(ssm.commandCalls(GetParameterCommand)).toHaveLength(1);
    expect(ssm.commandCalls(GetParameterCommand)[0]!.args[0].input).toEqual({
      Name: "/cd/r2-credentials",
      WithDecryption: true,
    });
  });
});

describe("thao tác đối tượng", () => {
  it("publicUrl chỉ có ở bucket public", () => {
    expect(adapter().publicUrl("f/n1/a.png")).toBe("https://pub-abc.r2.dev/f/n1/a.png");
    expect(adapter("r2-trash").publicUrl("f/n1/a.png")).toBeNull();
  });

  it("head trả null khi không có đối tượng", async () => {
    s3.on(HeadObjectCommand).rejects(
      Object.assign(new Error("NotFound"), {
        name: "NotFound",
        $metadata: { httpStatusCode: 404 },
      }),
    );
    expect(await adapter().head("nope")).toBeNull();
  });

  it("head trả kích thước và Content-Type", async () => {
    s3.on(HeadObjectCommand).resolves({ ContentLength: 42, ContentType: "image/png" });
    expect(await adapter().head("k")).toEqual({ size: 42, contentType: "image/png" });
  });

  it("listParts đọc hết các trang", async () => {
    s3.on(ListPartsCommand, { PartNumberMarker: undefined })
      .resolves({
        Parts: [{ PartNumber: 1, ETag: '"a"', Size: 10 }],
        IsTruncated: true,
        NextPartNumberMarker: "1",
      })
      .on(ListPartsCommand, { PartNumberMarker: "1" })
      .resolves({ Parts: [{ PartNumber: 2, ETag: '"b"', Size: 5 }], IsTruncated: false });

    expect(await adapter().listParts("k", "u1")).toEqual([
      { partNumber: 1, etag: '"a"', size: 10 },
      { partNumber: 2, etag: '"b"', size: 5 },
    ]);
  });

  it("completeMultipart sắp các phần theo thứ tự", async () => {
    s3.on(CompleteMultipartUploadCommand).resolves({});
    await adapter().completeMultipart("k", "u1", [
      { partNumber: 2, etag: "b" },
      { partNumber: 1, etag: "a" },
    ]);
    const input = s3.commandCalls(CompleteMultipartUploadCommand)[0]!.args[0].input;
    expect(input.MultipartUpload?.Parts).toEqual([
      { PartNumber: 1, ETag: "a" },
      { PartNumber: 2, ETag: "b" },
    ]);
  });

  it("abortMultipart bỏ qua upload đã không còn", async () => {
    s3.on(AbortMultipartUploadCommand).rejects(
      Object.assign(new Error("gone"), { name: "NoSuchUpload" }),
    );
    await expect(adapter().abortMultipart("k", "u1")).resolves.toBeUndefined();
  });

  it("copyFrom từ bucket public sang trash dùng CopyObject", async () => {
    s3.on(CopyObjectCommand).resolves({});
    await adapter("r2-trash").copyFrom(
      { location: "r2-public", key: "f/n1/a b.png" },
      "f/n1/a.png",
    );
    expect(s3.commandCalls(CopyObjectCommand)[0]!.args[0].input).toEqual({
      Bucket: "cd-trash",
      Key: "f/n1/a.png",
      CopySource: "cd-public/f/n1/a%20b.png",
    });
  });

  it("copyFrom từ S3 bị từ chối (phải stream)", async () => {
    await expect(adapter().copyFrom({ location: "s3", key: "k" }, "k")).rejects.toThrow(/stream/);
  });

  it("putStream ghi stream nhỏ bằng một lệnh PutObject", async () => {
    s3.on(PutObjectCommand).resolves({});
    await adapter().putStream("t/n1.webp", Readable.from([Buffer.from("abc")]), "image/webp");
    const input = s3.commandCalls(PutObjectCommand)[0]!.args[0].input;
    expect(input).toMatchObject({
      Bucket: "cd-public",
      Key: "t/n1.webp",
      ContentType: "image/webp",
    });
    expect(input.ContentDisposition).toBeUndefined();
  });

  it("putStream tệp HTML vào bucket public thì gắn Content-Disposition: attachment", async () => {
    s3.on(PutObjectCommand).resolves({});
    await adapter().putStream("f/n1/x.html", Readable.from([Buffer.from("<h1>")]), "text/html");
    const input = s3.commandCalls(PutObjectCommand)[0]!.args[0].input;
    expect(input.ContentDisposition).toBe("attachment");
  });

  it("SSM thiếu khoá thì báo lỗi rõ ràng", async () => {
    ssm.on(GetParameterCommand).resolves({ Parameter: { Value: "{}" } });
    await expect(adapter().presignGet("k", { expiresIn: 60 })).rejects.toThrow(/accessKeyId/);
  });
});
