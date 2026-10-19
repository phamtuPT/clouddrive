// fn-trash (M5) — Minh, T11. Route khớp với các operation có x-cd-module: trash trong openapi.yaml.
import { createRouter, notImplemented } from "@clouddrive/core";

export const handler = createRouter({
  "GET /trash": async () => notImplemented("listTrash"),
  "POST /trash/{id}/restore": async () => notImplemented("restoreTrash"),
  "DELETE /trash/{id}": async () => notImplemented("purgeTrash"),
  "GET /me/usage": async () => notImplemented("getUsage"),
});
