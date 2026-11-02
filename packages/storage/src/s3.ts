// Bản cài đặt StorageAdapter cho Amazon S3 — Minh (T06).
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
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { flag } from "@clouddrive/core";
import type { StorageAdapter } from "./adapter";
import { attachmentDisposition } from "./r2";
import type { PartInfo } from "./adapter";

export type S3AdapterOptions = { bucket: string };

export function createS3Adapter(opts: S3AdapterOptions): StorageAdapter {
  const client = new S3Client({});
  return {
    location: "s3",
    presignPut: (key, options) =>
      getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket: opts.bucket,
          Key: key,
          ContentType: options.contentType,
          ContentDisposition: options.contentDisposition,
        }),
        { expiresIn: options.expiresIn, signableHeaders: new Set(["content-type"]) },
      ),
    createMultipart: async (key, contentType) => {
      const { UploadId } = await client.send(
        new CreateMultipartUploadCommand({
          Bucket: opts.bucket,
          Key: key,
          ContentType: contentType,
        }),
      );
      if (!UploadId) throw new Error(`S3 không trả UploadId cho ${key}`);
      return UploadId;
    },
    presignPart: (key, uploadId, partNumber, expiresIn) =>
      getSignedUrl(
        client,
        new UploadPartCommand({
          Bucket: opts.bucket,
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
            Bucket: opts.bucket,
            Key: key,
            UploadId: uploadId,
            PartNumberMarker: marker,
          }),
        );
        for (const part of page.Parts ?? []) {
          if (part.PartNumber && part.ETag)
            parts.push({ partNumber: part.PartNumber, etag: part.ETag, size: part.Size ?? 0 });
        }
        marker = page.IsTruncated ? page.NextPartNumberMarker : undefined;
      } while (marker !== undefined);
      return parts;
    },
    completeMultipart: async (key, uploadId, parts) => {
      await client.send(
        new CompleteMultipartUploadCommand({
          Bucket: opts.bucket,
          Key: key,
          UploadId: uploadId,
          MultipartUpload: {
            Parts: parts
              .sort((a, b) => a.partNumber - b.partNumber)
              .map((part) => ({ PartNumber: part.partNumber, ETag: part.etag })),
          },
        }),
      );
    },
    abortMultipart: async (key, uploadId) => {
      await client.send(
        new AbortMultipartUploadCommand({ Bucket: opts.bucket, Key: key, UploadId: uploadId }),
      );
    },
    head: async (key) => {
      try {
        const result = await client.send(new HeadObjectCommand({ Bucket: opts.bucket, Key: key }));
        return { size: result.ContentLength ?? 0, contentType: result.ContentType };
      } catch (error) {
        const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
        if (e.name === "NotFound" || e.name === "NoSuchKey" || e.$metadata?.httpStatusCode === 404)
          return null;
        throw error;
      }
    },
    presignGet: (key, options) =>
      getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: opts.bucket,
          Key: key,
          // S3 chỉ nhận header ISO-8859-1: tên tiếng Việt phải mã hoá theo RFC 5987 (filename*=UTF-8''…)
          ResponseContentDisposition: options.downloadName
            ? attachmentDisposition(options.downloadName)
            : undefined,
        }),
        { expiresIn: options.expiresIn },
      ),
    publicUrl: () => null,
    getStream: async (key) => {
      const result = await client.send(new GetObjectCommand({ Bucket: opts.bucket, Key: key }));
      if (!result.Body) throw new Error(`S3 trả body rỗng cho ${key}`);
      return result.Body as Readable;
    },
    putStream: async (key, body, contentType) => {
      await new Upload({
        client,
        params: { Bucket: opts.bucket, Key: key, Body: body, ContentType: contentType },
      }).done();
    },
    copyFrom: async (source, destKey) => {
      // S3 không đọc được bucket R2: khác nhà cung cấp thì bên gọi phải stream (getStream → putStream).
      // R2 tắt thì "r2-*" cũng nằm trong bucket S3 này (xem factory.ts).
      if (source.location !== "s3" && flag("R2_ENABLED"))
        throw new Error("copyFrom chỉ dùng khi cùng nhà cung cấp; R2 → S3 phải stream");
      await client.send(
        new CopyObjectCommand({
          Bucket: opts.bucket,
          Key: destKey,
          CopySource: `${opts.bucket}/${encodeURIComponent(source.key).replace(/%2F/g, "/")}`,
        }),
      );
    },
    delete: async (key) => {
      await client.send(new DeleteObjectCommand({ Bucket: opts.bucket, Key: key }));
    },
  };
}
