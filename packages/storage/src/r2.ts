// Bản cài đặt StorageAdapter cho Cloudflare R2 (tương thích S3) — Tú (T12).
// Hai bucket: "r2-public" (bật r2.dev) và "r2-trash" (riêng tư). Khoá truy cập đọc từ SSM.
import { notImplemented } from "@clouddrive/core";
import type { StorageAdapter } from "./adapter";

export type R2AdapterOptions = {
  location: "r2-public" | "r2-trash";
  accountId: string;
  bucket: string;
  /** Chỉ có với r2-public, ví dụ https://pub-xxxx.r2.dev */
  publicBaseUrl?: string;
  /** Tên tham số SSM SecureString chứa {"accessKeyId","secretAccessKey"}. */
  credentialsParam: string;
};

export function createR2Adapter(opts: R2AdapterOptions): StorageAdapter {
  const { location, publicBaseUrl } = opts;
  return {
    location,
    presignPut: async () => notImplemented("r2.presignPut"),
    createMultipart: async () => notImplemented("r2.createMultipart"),
    presignPart: async () => notImplemented("r2.presignPart"),
    listParts: async () => notImplemented("r2.listParts"),
    completeMultipart: async () => notImplemented("r2.completeMultipart"),
    abortMultipart: async () => notImplemented("r2.abortMultipart"),
    head: async () => notImplemented("r2.head"),
    presignGet: async () => notImplemented("r2.presignGet"),
    publicUrl: (key) => (publicBaseUrl ? `${publicBaseUrl.replace(/\/$/, "")}/${key}` : null),
    getStream: async () => notImplemented("r2.getStream"),
    putStream: async () => notImplemented("r2.putStream"),
    copyFrom: async () => notImplemented("r2.copyFrom"),
    delete: async () => notImplemented("r2.delete"),
  };
}
