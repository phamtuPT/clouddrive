// fn-nodes (M2) — Minh, T05. Route khớp với các operation có x-cd-module: nodes trong openapi.yaml.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  AppError,
  createRouter,
  getNode,
  listChildren,
  putNode,
  updateNode,
  keys,
  nameKey,
  type NodeItem,
} from "@clouddrive/core";
import type { Node } from "@clouddrive/contracts";

const folder = z.object({
  name: z.string().trim().min(1).max(255),
  parentId: z.string().nullable(),
});
const update = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
    parentId: z.string().nullable().optional(),
  })
  .refine((v) => v.name !== undefined || v.parentId !== undefined);
const resolve = z.object({ path: z.string().regex(/^\/(?:[^/]+\/?)*$/), create: z.boolean() });
const now = () => new Date().toISOString();
const asNode = (item: NodeItem): Node => ({
  id: item.id,
  type: item.type,
  name: item.name,
  parentId: item.parentId,
  status: item.status,
  moving: item.moving,
  sizeBytes: item.sizeBytes,
  mimeType: item.mimeType,
  visibility: item.visibility,
  publicUrl: item.publicUrl ?? null,
  thumbnailUrl: item.thumbnailUrl ?? null,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});
const owned = (ctx: { caller: { userId: string } | null }) => {
  if (!ctx.caller) throw new AppError("UNAUTHORIZED");
  return ctx.caller.userId;
};
const checkParent = async (userId: string, parentId: string | null) => {
  if (!parentId) return;
  const parent = await getNode(userId, parentId);
  if (!parent || parent.type !== "folder" || parent.status !== "ready")
    throw new AppError("NOT_FOUND", "Thư mục cha không tồn tại");
};
const node = (userId: string, id: string) =>
  getNode(userId, id).then((value) => {
    if (!value || value.status === "trashed")
      throw new AppError("NOT_FOUND", "Không tìm thấy node");
    return value;
  });

export const handler = createRouter({
  "GET /nodes": async (ctx) => {
    const userId = owned(ctx);
    const parentId = ctx.query.parentId ?? null;
    await checkParent(userId, parentId);
    const page = await listChildren(
      userId,
      parentId,
      Math.min(Number(ctx.query.limit ?? 50), 100),
      ctx.query.cursor,
    );
    return {
      items: page.items.filter((item) => item.status === "ready").map(asNode),
      nextCursor: page.nextCursor,
    };
  },
  "GET /nodes/{id}": async (ctx) => {
    const userId = owned(ctx);
    const current = await node(userId, ctx.params.id!);
    const breadcrumb: { id: string; name: string }[] = [];
    let parentId = current.parentId;
    for (let i = 0; parentId && i < 100; i += 1) {
      const parent = await node(userId, parentId);
      breadcrumb.unshift({ id: parent.id, name: parent.name });
      parentId = parent.parentId;
    }
    return { ...asNode(current), breadcrumb };
  },
  "PATCH /nodes/{id}": async (ctx) => {
    const userId = owned(ctx);
    const current = await node(userId, ctx.params.id!);
    const body = update.parse(ctx.body);
    if (body.parentId !== undefined) {
      await checkParent(userId, body.parentId);
      if (body.parentId === current.id)
        throw new AppError("INVALID_MOVE", "Không thể đưa node vào chính nó");
      let parentId = body.parentId;
      for (let i = 0; parentId && i < 100; i += 1) {
        if (parentId === current.id)
          throw new AppError("INVALID_MOVE", "Không thể tạo vòng lặp thư mục");
        parentId = (await getNode(userId, parentId))?.parentId ?? null;
      }
    }
    const result = await updateNode(userId, current.id, {
      ...(body.name === undefined ? {} : { name: body.name }),
      ...(body.parentId === undefined ? {} : { parentId: body.parentId }),
      ...(body.name === undefined && body.parentId === undefined ? {} : { updatedAt: now() }),
    });
    return asNode(result);
  },
  "DELETE /nodes/{id}": async (ctx) => {
    const userId = owned(ctx);
    const current = await node(userId, ctx.params.id!);
    const trashedAt = now();
    const purgeAfter = new Date(Date.now() + 30 * 86400000).toISOString();
    return asNode(
      await updateNode(userId, current.id, {
        status: "trashed",
        updatedAt: trashedAt,
        trashedAt,
        purgeAfter,
        GSI1PK: keys.trashGsi1Pk(userId),
        GSI1SK: keys.trashGsi1Sk(trashedAt),
        GSI2PK: keys.purgeGsi2Pk(),
        GSI2SK: keys.purgeGsi2Sk(purgeAfter, userId, current.id),
      }),
    );
  },
  "POST /folders": async (ctx) => {
    const userId = owned(ctx);
    const body = folder.parse(ctx.body);
    await checkParent(userId, body.parentId);
    const createdAt = now();
    const item: NodeItem = {
      id: randomUUID(),
      type: "folder",
      name: body.name,
      parentId: body.parentId,
      status: "ready",
      moving: false,
      publicUrl: null,
      thumbnailUrl: null,
      createdAt,
      updatedAt: createdAt,
      GSI1PK: keys.childrenGsi1Pk(userId, body.parentId),
      GSI1SK: keys.childrenGsi1Sk("folder", body.name, ""),
    };
    try {
      await putNode(userId, item);
    } catch (error) {
      if ((error as { name?: string }).name === "ConditionalCheckFailedException")
        throw new AppError("INVALID_MOVE", "Tên thư mục đã tồn tại");
      throw error;
    }
    return (await import("@clouddrive/core")).reply(asNode(item), 201);
  },
  "POST /folders/resolve": async (ctx) => {
    const userId = owned(ctx);
    const body = resolve.parse(ctx.body);
    let parentId: string | null = null;
    for (const name of body.path.split("/").filter(Boolean)) {
      const page = await listChildren(userId, parentId, 100);
      const found = page.items.find(
        (item) =>
          item.type === "folder" && item.status === "ready" && nameKey(item.name) === nameKey(name),
      );
      if (found) {
        parentId = found.id;
        continue;
      }
      if (!body.create) return { folderId: null };
      const createdAt = now();
      const item: NodeItem = {
        id: randomUUID(),
        type: "folder",
        name,
        parentId,
        status: "ready",
        moving: false,
        publicUrl: null,
        thumbnailUrl: null,
        createdAt,
        updatedAt: createdAt,
        GSI1PK: keys.childrenGsi1Pk(userId, parentId),
        GSI1SK: keys.childrenGsi1Sk("folder", name, randomUUID()),
      };
      await putNode(userId, item);
      parentId = item.id;
    }
    return { folderId: parentId };
  },
});
