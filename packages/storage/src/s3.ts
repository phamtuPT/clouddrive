// Bản cài đặt StorageAdapter cho Amazon S3 — Minh (T06).
import { notImplemented } from "@clouddrive/core";
import type { StorageAdapter } from "./adapter";

export type S3AdapterOptions = { bucket: string };

export function createS3Adapter(opts: S3AdapterOptions): StorageAdapter {
  void opts;
  return {
    location: "s3",
    presignPut: async () => notImplemented("s3.presignPut"),
    createMultipart: async () => notImplemented("s3.createMultipart"),
    presignPart: async () => notImplemented("s3.presignPart"),
    listParts: async () => notImplemented("s3.listParts"),
    completeMultipart: async () => notImplemented("s3.completeMultipart"),
    abortMultipart: async () => notImplemented("s3.abortMultipart"),
    head: async () => notImplemented("s3.head"),
    presignGet: async () => notImplemented("s3.presignGet"),
    publicUrl: () => null,
    getStream: async () => notImplemented("s3.getStream"),
    putStream: async () => notImplemented("s3.putStream"),
    copyFrom: async () => notImplemented("s3.copyFrom"),
    delete: async () => notImplemented("s3.delete"),
  };
}
