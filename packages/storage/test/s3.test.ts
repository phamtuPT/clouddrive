import { describe, expect, it } from "vitest";
import { attachmentDisposition } from "../src/r2";
import { createS3Adapter } from "../src/s3";

describe("createS3Adapter.presignGet", () => {
  it("mã hoá tên tải xuống tiếng Việt theo RFC 5987 (S3 từ chối header ngoài ISO-8859-1)", async () => {
    process.env.AWS_REGION ??= "ap-southeast-1";
    process.env.AWS_ACCESS_KEY_ID ??= "test";
    process.env.AWS_SECRET_ACCESS_KEY ??= "test";
    const url = new URL(
      await createS3Adapter({ bucket: "b" }).presignGet("f/x/a.docx", {
        expiresIn: 60,
        downloadName: "Tài liệu mới.docx",
      }),
    );
    const cd = url.searchParams.get("response-content-disposition") ?? "";
    expect(cd).toBe(attachmentDisposition("Tài liệu mới.docx"));
    expect([...cd].every((c) => c.charCodeAt(0) < 128)).toBe(true);
  });
});
