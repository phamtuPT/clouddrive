// fn-nodes (M2) — Minh, T05. Route khớp với các operation có x-cd-module: nodes trong openapi.yaml.
import { createRouter, notImplemented } from "@clouddrive/core";

export const handler = createRouter({
  "GET /nodes": async () => notImplemented("listNodes"),
  "GET /nodes/{id}": async () => notImplemented("getNode"),
  "PATCH /nodes/{id}": async () => notImplemented("updateNode"),
  "DELETE /nodes/{id}": async () => notImplemented("deleteNode"),
  "POST /folders": async () => notImplemented("createFolder"),
  "POST /folders/resolve": async () => notImplemented("resolveFolder"),
});
