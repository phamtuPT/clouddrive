// Bản cài đặt StorageAdapter cho Cloudflare R2 (tương thích S3) — Tú (T12).
// Hai bucket: "r2-public" (bật r2.dev) và "r2-trash" (riêng tư). Khoá truy cập đọc từ SSM.
import type { Readable } from "node:stream";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CopyObjectCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListPartsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PART_SIZE } from "@clouddrive/contracts";
import { env } from "@clouddrive/core";
import { PUBLIC_CACHE_CONTROL, type PartInfo, type StorageAdapter } from "./adapter";

export type R2AdapterOptions = {
  location: "r2-public" | "r2-trash";
  accountId: string;
  bucket: string;
  /** Chỉ có với r2-public, ví dụ https://pub-xxxx.r2.dev */
  publicBaseUrl?: string;
  /** Tên tham số SSM SecureString chứa {"accessKeyId","secretAccessKey"}. */
  credentialsParam: string;
};

type R2Credentials = { accessKeyId: string; secretAccessKey: string };

const ssm = new SSMClient({});
const credentialsCache = new Map<string, Promise<R2Credentials>>();

/** Đọc khoá R2 từ SSM một lần mỗi container; lỗi thì lần sau đọc lại. */
function loadCredentials(param: string): Promise<R2Credentials> {
  let cached = credentialsCache.get(param);
  if (!cached) {
    cached = ssm
      .send(new GetParameterCommand({ Name: param, WithDecryption: true }))
      .then(({ Parameter }) => {
        const parsed = JSON.parse(Parameter?.Value ?? "{}") as Partial<R2Credentials>;
        if (!parsed.accessKeyId || !parsed.secretAccessKey) {
          throw new Error(`Tham số SSM ${param} thiếu accessKeyId hoặc secretAccessKey`);
        }
        return { accessKeyId: parsed.accessKeyId, secretAccessKey: parsed.secretAccessKey };
      })
      .catch((err: unknown) => {
        credentialsCache.delete(param);
        throw err;
      });
    credentialsCache.set(param, cached);
  }
  return cached;
}

/** Chỉ dùng trong unit test. */
export function resetR2CredentialsCache() {
  credentialsCache.clear();
}

/** attachment; filename*=UTF-8''… theo RFC 5987 (giữ được tên tiếng Việt). */
export function attachmentDisposition(filename: string): string {
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename*=UTF-8''${encoded}`;
}

/** HTML/SVG/JS công khai trên r2.dev có thể bị lợi dụng làm trang lừa đảo → luôn tải về (mục 4.2). */
export function forcesAttachment(contentType: string): boolean {
  const type = contentType.split(";")[0]!.trim().toLowerCase();
  return /^(text\/html|application\/xhtml\+xml|image\/svg\+xml|(text|application)\/(x-)?javascript)$/.test(
    type,
  );
}

const isNotFound = (err: unknown) => {
  const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
  return e.name === "NotFound" || e.name === "NoSuchKey" || e.$metadata?.httpStatusCode === 404;
};

export function createR2Adapter(opts: R2AdapterOptions): StorageAdapter {
  const { location, bucket, publicBaseUrl } = opts;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${opts.accountId}.r2.cloudflarestorage.com`,
    credentials: () => loadCredentials(opts.credentialsParam),
    // R2 không nhận checksum mặc định của SDK mới; để mặc định thì presigned PUT hỏng.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  /** Đối tượng công khai phải được CDN hỏi lại R2 mỗi lần (xem PUBLIC_CACHE_CONTROL). */
  const cacheControl = location === "r2-public" ? PUBLIC_CACHE_CONTROL : undefined;

  /** Bucket R2 ứng với một nơi lưu (copyFrom giữa public ↔ trash). */
  const bucketOf = (loc: "r2-public" | "r2-trash") =>
    loc === location ? bucket : env(loc === "r2-public" ? "R2_PUBLIC_BUCKET" : "R2_TRASH_BUCKET");

  return {
    location,

    presignPut: (key, { contentType, contentDisposition, expiresIn }) =>
      getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          ContentType: contentType,
          ContentDisposition: contentDisposition,
          CacheControl: cacheControl,
        }),
        // Mặc định SDK không ký Content-Type; ký vào để client không đổi được loại tệp (mục 4.2).
        // Bucket công khai ký thêm Cache-Control: client phải gửi đúng header API trả về.
        {
          expiresIn,
          signableHeaders: new Set(
            cacheControl ? ["content-type", "cache-control"] : ["content-type"],
          ),
        },
      ),

    createMultipart: async (key, contentType) => {
      const { UploadId } = await client.send(
        new CreateMultipartUploadCommand({
          Bucket: bucket,
          Key: key,
          ContentType: contentType,
          CacheControl: cacheControl,
        }),
      );
      if (!UploadId) throw new Error(`R2 không trả UploadId cho ${key}`);
      return UploadId;
    },

    presignPart: (key, uploadId, partNumber, expiresIn) =>
      getSignedUrl(
        client,
        new UploadPartCommand({
          Bucket: bucket,
          Key: key,
          UploadId: uploadId,
          PartNumber: partNumber,
        }),
        { expiresIn },
      ),

    listParts: async (key, uploadId) => {
      const parts: PartInfo[] = [];
      let marker: string | undefined;
      do {
        const page = await client.send(
          new ListPartsCommand({
            Bucket: bucket,
            Key: key,
            UploadId: uploadId,
            PartNumberMarker: marker,
          }),
        );
        for (const p of page.Parts ?? []) {
          parts.push({ partNumber: p.PartNumber!, etag: p.ETag!, size: p.Size ?? 0 });
        }
        marker = page.IsTruncated ? page.NextPartNumberMarker : undefined;
      } while (marker);
      return parts;
    },

    completeMultipart: async (key, uploadId, parts) => {
      await client.send(
        new CompleteMultipartUploadCommand({
          Bucket: bucket,
          Key: key,
          UploadId: uploadId,
          MultipartUpload: {
            Parts: [...parts]
              .sort((a, b) => a.partNumber - b.partNumber)
              .map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })),
          },
        }),
      );
    },

    abortMultipart: async (key, uploadId) => {
      try {
        await client.send(
          new AbortMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId: uploadId }),
        );
      } catch (err) {
        // Đã huỷ / đã hoàn tất rồi thì coi như xong
        if ((err as { name?: string }).name !== "NoSuchUpload" && !isNotFound(err)) throw err;
      }
    },

    head: async (key) => {
      try {
        const res = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return { size: res.ContentLength ?? 0, contentType: res.ContentType };
      } catch (err) {
        if (isNotFound(err)) return null;
        throw err;
      }
    },

    presignGet: (key, { expiresIn, downloadName }) =>
      getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
          ResponseContentDisposition: downloadName
            ? attachmentDisposition(downloadName)
            : undefined,
        }),
        { expiresIn },
      ),

    publicUrl: (key) => (publicBaseUrl ? `${publicBaseUrl.replace(/\/$/, "")}/${key}` : null),

    getStream: async (key) => {
      const { Body } = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (!Body) throw new Error(`R2 trả body rỗng cho ${key}`);
      return Body as Readable;
    },

    putStream: async (key, body, contentType) => {
      // Upload tự chia multipart khi stream lớn; R2 bắt buộc các phần cùng kích thước nên cố định PART_SIZE.
      await new Upload({
        client,
        params: {
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: cacheControl,
          // Worker chuyển kho ghi thẳng vào bucket public nên phải tự thêm header này
          ContentDisposition:
            location === "r2-public" && forcesAttachment(contentType) ? "attachment" : undefined,
        },
        partSize: PART_SIZE,
        queueSize: 4,
      }).done();
    },

    copyFrom: async (src, destKey) => {
      if (src.location === "s3") {
        throw new Error("copyFrom chỉ dùng khi cùng nhà cung cấp; S3 → R2 phải stream");
      }
      const copySource = `${bucketOf(src.location)}/${src.key.split("/").map(encodeURIComponent).join("/")}`;
      await client.send(
        new CopyObjectCommand({ Bucket: bucket, Key: destKey, CopySource: copySource }),
      );
    },

    delete: async (key) => {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
  };
}
