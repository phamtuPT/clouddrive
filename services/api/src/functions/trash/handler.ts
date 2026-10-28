// fn-trash (M5) — Minh, T11. Route khớp với các operation có x-cd-module: trash trong openapi.yaml.
import {
  AppError,
  createRouter,
  decrementUsed,
  getNode,
  listTrash,
  updateNode,
  keys,
  profile,
} from "@clouddrive/core";
import { getAdapter } from "@clouddrive/storage";

const uid = (ctx: { caller: { userId: string } | null }) => {
  if (!ctx.caller) throw new AppError("UNAUTHORIZED");
  return ctx.caller.userId;
};
const view = (item: Awaited<ReturnType<typeof getNode>>) =>
  item && {
    id: item.id,
    type: item.type,
    name: item.name,
    parentId: item.parentId,
    status: item.status,
    moving: item.moving,
    sizeBytes: item.sizeBytes,
    mimeType: item.mimeType,
    visibility: item.visibility,
    publicUrl: null,
    thumbnailUrl: null,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    trashedAt: item.trashedAt ?? item.updatedAt,
    purgeAfter: item.purgeAfter ?? item.updatedAt,
  };

export const handler = createRouter({
  "GET /trash": async (ctx) => {
    const userId = uid(ctx);
    const page = await listTrash(
      userId,
      Math.min(Number(ctx.query.limit ?? 50), 100),
      ctx.query.cursor,
    );
    return { items: page.items.map(view).filter(Boolean), nextCursor: page.nextCursor };
  },
  "POST /trash/{id}/restore": async (ctx) => {
    const userId = uid(ctx);
    const item = await getNode(userId, ctx.params.id!);
    if (!item || item.status !== "trashed")
      throw new AppError("NOT_FOUND", "Không tìm thấy mục trong thùng rác");
    const parent = item.parentId ? await getNode(userId, item.parentId) : null;
    const restored = await updateNode(userId, item.id, {
      status: "ready",
      updatedAt: new Date().toISOString(),
      GSI1PK: keys.childrenGsi1Pk(userId, parent?.status === "ready" ? item.parentId : null),
      GSI1SK: keys.childrenGsi1Sk(item.type, item.name, item.id),
      GSI2PK: undefined,
      GSI2SK: undefined,
    });
    return view(restored);
  },
  "DELETE /trash/{id}": async (ctx) => {
    const userId = uid(ctx);
    const item = await getNode(userId, ctx.params.id!);
    if (!item || item.status !== "trashed")
      throw new AppError("NOT_FOUND", "Không tìm thấy mục trong thùng rác");
    if (item.storageKey && item.location) await getAdapter(item.location).delete(item.storageKey);
    if (item.sizeBytes) await decrementUsed(userId, item.sizeBytes);
    const { deleteNode } = await import("@clouddrive/core");
    await deleteNode(userId, item.id);
    return null;
  },
  "GET /me/usage": async (ctx) => {
    const userId = uid(ctx);
    const p = await profile(userId);
    return {
      quotaBytes: p.quotaBytes,
      usedBytes: p.usedBytes,
      percent: p.quotaBytes ? Math.round((p.usedBytes / p.quotaBytes) * 100) : 0,
    };
  },
});
