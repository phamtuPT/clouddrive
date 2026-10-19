// fn-shares (M4) — Minh, T09. Route khớp với các operation có x-cd-module: shares trong openapi.yaml.
import { createRouter, notImplemented } from "@clouddrive/core";

export const handler = createRouter({
  "PATCH /files/{id}/visibility": async () => notImplemented("setVisibility"),
  "POST /files/{id}/shares": async () => notImplemented("createShare"),
  "GET /shares": async () => notImplemented("listShares"),
  "DELETE /shares/{id}": async () => notImplemented("revokeShare"),
  "GET /public/shares/{id}": async () => notImplemented("getPublicShare"),
  "POST /public/shares/{id}/download": async () => notImplemented("downloadPublicShare"),
});
