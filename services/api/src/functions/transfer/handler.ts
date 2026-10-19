// fn-transfer (M3) — Minh, T06. Route khớp với các operation có x-cd-module: transfer trong openapi.yaml.
import { createRouter, notImplemented } from "@clouddrive/core";

export const handler = createRouter({
  "POST /files/upload-url": async () => notImplemented("createUploadUrl"),
  "POST /files/{id}/parts": async () => notImplemented("signUploadParts"),
  "DELETE /files/{id}/upload": async () => notImplemented("abortUpload"),
  "POST /files/{id}/complete": async () => notImplemented("completeUpload"),
  "GET /files/{id}/download-url": async () => notImplemented("getDownloadUrl"),
});
