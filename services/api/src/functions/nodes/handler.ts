// fn-nodes (M2) — Minh, T05. Route khớp với các operation có x-cd-module: nodes trong openapi.yaml.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  AppError,
  assertFolder,
  createRouter,
  findChildByName,
  getNode,
  listChildren,
  pageLimit,
  putNode,
  reply,
  toNode,
  updateNode,
  keys,
  type NodeItem,
} from "@clouddrive/core";
import { filesAt, moveAll, present } from "../../domain/files";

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
const owned = (ctx: { caller: { userId: string } | null }) => {
  if (!ctx.caller) throw new AppError("UNAUTHORIZED");
  return ctx.caller.userId;
};
const node = (userId: string, id: string) =>
  getNode(userId, id).then((value) => {
    if (!value || value.status === "trashed")
      throw new AppError("NOT_FOUND", "Không tìm thấy node");
    return value;
  });
/** Trong một thư mục không được có hai thư mục con trùng tên (so theo nameKey). */
const assertFolderNameFree = async (
  userId: string,
  parentId: string | null,
  name: string,
  exceptId?: string,
) => {
  const existing = await findChildByName(userId, parentId, "folder", name);
  if (existing && existing.id !== exceptId)
    throw new AppError("INVALID_MOVE", "Tên thư mục đã tồn tại");
};
const newFolder = (userId: string, name: string, parentId: string | null): NodeItem => {
  const id = randomUUID();
  const createdAt = now();
  return {
    id,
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
    GSI1SK: keys.childrenGsi1Sk("folder", name, id),
  };
};

export const handler = createRouter({
  "GET /nodes": async (ctx) => {
    const userId = owned(ctx);
    const parentId = ctx.query.parentId ?? null;
    await assertFolder(userId, parentId);
    const page = await listChildren(userId, parentId, pageLimit(ctx.query.limit), ctx.query.cursor);
    return {
      items: await Promise.all(page.items.filter((item) => item.status === "ready").map(present)),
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
    return { ...(await present(current)), breadcrumb };
  },
  "PATCH /nodes/{id}": async (ctx) => {
    const userId = owned(ctx);
    const current = await node(userId, ctx.params.id!);
    const body = update.parse(ctx.body);
    if (current.moving) throw new AppError("NODE_BUSY", "Tệp đang được chuyển kho");
    const name = body.name ?? current.name;
    const parentId = body.parentId === undefined ? current.parentId : body.parentId;
    if (body.parentId !== undefined) {
      await assertFolder(userId, body.parentId);
      let ancestor = body.parentId;
      for (let i = 0; ancestor && i < 100; i += 1) {
        if (ancestor === current.id)
          throw new AppError("INVALID_MOVE", "Không thể đưa thư mục vào chính nó hoặc thư mục con");
        ancestor = (await getNode(userId, ancestor))?.parentId ?? null;
      }
    }
    if (current.type === "folder") await assertFolderNameFree(userId, parentId, name, current.id);
    // GSI1 phải đi theo tên và thư mục cha, nếu không node vẫn hiện ở chỗ cũ / sai thứ tự
    const result = await updateNode(userId, current.id, {
      name,
      parentId,
      updatedAt: now(),
      ...(current.status === "ready"
        ? {
            GSI1PK: keys.childrenGsi1Pk(userId, parentId),
            GSI1SK: keys.childrenGsi1Sk(current.type, name, current.id),
          }
        : {}),
    });
    return present(result);
  },
  "DELETE /nodes/{id}": async (ctx) => {
    const userId = owned(ctx);
    const current = await node(userId, ctx.params.id!);
    if (current.moving) throw new AppError("NODE_BUSY", "Tệp đang được chuyển kho");
    // Duyệt cây trước khi đổi gì: quá lớn hoặc có tệp đang chuyển thì từ chối luôn
    const publicFiles = await filesAt(userId, current, "r2-public");
    const trashedAt = now();
    const purgeAfter = new Date(Date.now() + 30 * 86400000).toISOString();
    const trashed = await updateNode(userId, current.id, {
      status: "trashed",
      updatedAt: trashedAt,
      trashedAt,
      purgeAfter,
      GSI1PK: keys.trashGsi1Pk(userId),
      GSI1SK: keys.trashGsi1Sk(trashedAt),
      GSI2PK: keys.purgeGsi2Pk(),
      GSI2SK: keys.purgeGsi2Sk(purgeAfter, userId, current.id),
    });
    // Tệp công khai sang bucket trash để link R2 tắt (mục 3.2)
    await moveAll(userId, publicFiles, "r2-trash", "TRASH");
    return toNode({ ...trashed, moving: publicFiles.some((f) => f.id === current.id) });
  },
  "POST /folders": async (ctx) => {
    const userId = owned(ctx);
    const body = folder.parse(ctx.body);
    await assertFolder(userId, body.parentId);
    await assertFolderNameFree(userId, body.parentId, body.name);
    const item = newFolder(userId, body.name, body.parentId);
    await putNode(userId, item);
    return reply(toNode(item), 201);
  },
  "POST /folders/resolve": async (ctx) => {
    const userId = owned(ctx);
    const body = resolve.parse(ctx.body);
    let parentId: string | null = null;
    for (const name of body.path.split("/").filter(Boolean)) {
      const found = await findChildByName(userId, parentId, "folder", name);
      if (found) {
        parentId = found.id;
        continue;
      }
      if (!body.create) return { folderId: null };
      const item = newFolder(userId, name, parentId);
      await putNode(userId, item);
      parentId = item.id;
    }
    return { folderId: parentId };
  },
});
