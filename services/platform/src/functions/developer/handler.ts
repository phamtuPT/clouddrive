// fn-developer (M7) — Tú, T14a. Route khớp với các operation có x-cd-module: developer trong openapi.yaml.
// Tạo khoá: CreateApiKey (giá trị cd_live_… tự sinh) + CreateUsagePlanKey + ghi APIKEY#{id}; tối đa 5 khoá/người.
// Thu hồi: UpdateApiKey enabled=false + ghi revokedAt (không xoá, để còn thống kê).
// Thống kê: GetUsage của Usage Plan, cộng theo ngày cho mọi khoá của người dùng.
import { createRouter, notImplemented } from "@clouddrive/core";

export const handler = createRouter({
  "POST /developer/keys": async () => notImplemented("createApiKey"),
  "GET /developer/keys": async () => notImplemented("listApiKeys"),
  "DELETE /developer/keys/{id}": async () => notImplemented("revokeApiKey"),
  "GET /developer/usage": async () => notImplemented("getDeveloperUsage"),
});
