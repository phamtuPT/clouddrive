// fn-trash (M5) — Minh, T11. Route khớp với các operation có x-cd-module: trash trong openapi.yaml.
import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import {
  AppError,
  createRouter,
  env,
  findChildByName,
  getNode,
  listTrash,
  pageLimit,
  reply,
  toNode,
  updateNode,
  keys,
  profile,
  type NodeItem,
} from "@clouddrive/core";
import { filesAt, moveAll, present } from "../../domain/files";
import type { PurgeEvent } from "../purge-job/handler";

let lambda: LambdaClient | undefined;

const uid = (ctx: { caller: { userId: string } | null }) => {
  if (!ctx.caller) throw new AppError("UNAUTHORIZED");
  return ctx.caller.userId;
};
const view = (item: NodeItem) => ({
  ...toNode(item),
  publicUrl: null,
  thumbnailUrl: null,
  trashedAt: item.trashedAt ?? item.updatedAt,
  purgeAfter: item.purgeAfter ?? item.updatedAt,
});
const trashed = async (userId: string, id: string) => {
  const item = await getNode(userId, id);
  if (!item || item.status !== "trashed")
    throw new AppError("NOT_FOUND", "Không tìm thấy mục trong thùng rác");
  return item;
};

export const handler = createRouter({
  "GET /trash": async (ctx) => {
    const userId = uid(ctx);
    const page = await listTrash(userId, pageLimit(ctx.query.limit), ctx.query.cursor);
    return { items: page.items.map(view), nextCursor: page.nextCursor };
  },
  "POST /trash/{id}/restore": async (ctx) => {
    const userId = uid(ctx);
    const item = await trashed(userId, ctx.params.id!);
    const parent = item.parentId ? await getNode(userId, item.parentId) : null;
    // Thư mục cha không còn hoạt động thì khôi phục về gốc
    const parentId = parent?.status === "ready" ? item.parentId : null;
    if (item.type === "folder") {
      const existing = await findChildByName(userId, parentId, "folder", item.name);
      if (existing) throw new AppError("INVALID_MOVE", "Đã có thư mục cùng tên ở nơi khôi phục");
    }
    const trashFiles = await filesAt(userId, { ...item, status: "ready" }, "r2-trash");
    const restored = await updateNode(userId, item.id, {
      status: "ready",
      parentId,
      updatedAt: new Date().toISOString(),
      GSI1PK: keys.childrenGsi1Pk(userId, parentId),
      GSI1SK: keys.childrenGsi1Sk(item.type, item.name, item.id),
      GSI2PK: undefined,
      GSI2SK: undefined,
      trashedAt: undefined,
      purgeAfter: undefined,
    });
    // Tệp công khai về lại bucket public để link R2 mở lại
    await moveAll(userId, trashFiles, "r2-public", "RESTORE");
    return present({ ...restored, moving: trashFiles.some((f) => f.id === item.id) });
  },
  "DELETE /trash/{id}": async (ctx) => {
    const userId = uid(ctx);
    const item = await trashed(userId, ctx.params.id!);
    // Thư mục có thể rất lớn: giao cho purge-job (timeout 15 phút) thay vì xoá trong request
    const payload: PurgeEvent = { userId, nodeId: item.id };
    lambda ??= new LambdaClient({});
    await lambda.send(
      new InvokeCommand({
        FunctionName: env("PURGE_FUNCTION_NAME"),
        InvocationType: "Event",
        Payload: Buffer.from(JSON.stringify(payload)),
      }),
    );
    return reply(null, 202);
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
