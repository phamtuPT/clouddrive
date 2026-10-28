// fn-shares (M4) — Minh, T09. Route khớp với các operation có x-cd-module: shares trong openapi.yaml.
import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  AppError,
  createRouter,
  ddb,
  getNode,
  tableName,
  updateNode,
  keys,
  sendMessage,
  env,
} from "@clouddrive/core";
import { getAdapter } from "@clouddrive/storage";

const create = z.object({
  expiresIn: z.enum(["1h", "1d", "7d"]).nullable(),
  password: z.string().min(1).max(200).optional(),
  maxDownloads: z.number().int().positive().nullable().optional(),
});
const visibility = z.object({ visibility: z.enum(["public", "private"]) });
const uid = (ctx: { caller: { userId: string } | null }) => {
  if (!ctx.caller) throw new AppError("UNAUTHORIZED");
  return ctx.caller.userId;
};
type ShareItem = {
  PK: string;
  SK: "META";
  id: string;
  userId: string;
  nodeId: string;
  fileName: string;
  expiresAt: string | null;
  maxDownloads: number | null;
  downloadCount: number;
  passwordHash?: string;
  revoked: boolean;
  createdAt: string;
  GSI1PK: string;
  GSI1SK: string;
  lockUntil?: string;
  failedAttempts?: number;
};
const shareView = (share: ShareItem) => ({
  id: share.id,
  nodeId: share.nodeId,
  fileName: share.fileName,
  link: `${env("SHARE_BASE_URL").replace(/\/$/, "")}/s/${share.id}`,
  expiresAt: share.expiresAt,
  maxDownloads: share.maxDownloads,
  downloadCount: share.downloadCount,
  hasPassword: Boolean(share.passwordHash),
  revoked: share.revoked,
  createdAt: share.createdAt,
});
const getShare = async (id: string) => {
  const result = await ddb().send(
    new GetCommand({ TableName: tableName(), Key: { PK: keys.sharePk(id), SK: keys.metaSk() } }),
  );
  return result.Item as ShareItem | undefined;
};
const assertActive = (share: ShareItem) => {
  if (share.revoked) throw new AppError("SHARE_REVOKED", "Link đã bị thu hồi");
  if (share.expiresAt && Date.parse(share.expiresAt) <= Date.now())
    throw new AppError("SHARE_EXPIRED", "Link đã hết hạn");
  if (share.maxDownloads !== null && share.downloadCount >= share.maxDownloads)
    throw new AppError("SHARE_EXHAUSTED", "Link đã hết lượt tải");
};

export const handler = createRouter({
  "PATCH /files/{id}/visibility": async (ctx) => {
    const userId = uid(ctx);
    const item = await getNode(userId, ctx.params.id!);
    if (!item || item.type !== "file" || item.status !== "ready")
      throw new AppError("NOT_FOUND", "Không tìm thấy tệp");
    const body = visibility.parse(ctx.body);
    if (item.visibility === body.visibility) return item;
    if (item.sizeBytes && item.sizeBytes > 200 * 1024 * 1024)
      throw new AppError("VISIBILITY_SIZE_LIMIT", "Tệp quá lớn để đổi chế độ");
    const updated = await updateNode(userId, item.id, {
      visibility: body.visibility,
      moving: true,
      updatedAt: new Date().toISOString(),
    });
    const from = item.location ?? (item.visibility === "public" ? "r2-public" : "s3");
    const to = body.visibility === "public" ? "r2-public" : "s3";
    await sendMessage(env("MOVE_QUEUE_URL"), {
      type: "MOVE_STORAGE",
      nodeId: item.id,
      userId,
      from,
      to,
      reason: "VISIBILITY",
      requestedAt: new Date().toISOString(),
    });
    return updated;
  },
  "POST /files/{id}/shares": async (ctx) => {
    const userId = uid(ctx);
    const item = await getNode(userId, ctx.params.id!);
    if (!item || item.type !== "file" || item.status !== "ready")
      throw new AppError("NOT_FOUND", "Không tìm thấy tệp");
    const body = create.parse(ctx.body);
    const createdAt = new Date().toISOString();
    const expiresAt = body.expiresIn
      ? new Date(
          Date.now() + { "1h": 3600000, "1d": 86400000, "7d": 604800000 }[body.expiresIn],
        ).toISOString()
      : null;
    const id = randomUUID();
    const share: ShareItem = {
      PK: keys.sharePk(id),
      SK: "META",
      id,
      userId,
      nodeId: item.id,
      fileName: item.name,
      expiresAt,
      maxDownloads: body.maxDownloads ?? null,
      downloadCount: 0,
      passwordHash: body.password ? await bcrypt.hash(body.password, 12) : undefined,
      revoked: false,
      createdAt,
      GSI1PK: keys.sharesGsi1Pk(userId),
      GSI1SK: `${createdAt}#${id}`,
    };
    await ddb().send(new PutCommand({ TableName: tableName(), Item: share }));
    return shareView(share);
  },
  "GET /shares": async (ctx) => {
    const userId = uid(ctx);
    const result = await ddb().send(
      new QueryCommand({
        TableName: tableName(),
        IndexName: "GSI1",
        KeyConditionExpression: "GSI1PK = :pk",
        ExpressionAttributeValues: { ":pk": keys.sharesGsi1Pk(userId) },
        Limit: Math.min(Number(ctx.query.limit ?? 50), 100),
      }),
    );
    return {
      items: ((result.Items as ShareItem[] | undefined) ?? []).map(shareView),
      nextCursor: null,
    };
  },
  "DELETE /shares/{id}": async (ctx) => {
    const userId = uid(ctx);
    const share = await getShare(ctx.params.id!);
    if (!share || share.userId !== userId) throw new AppError("NOT_FOUND", "Không tìm thấy link");
    await ddb().send(
      new UpdateCommand({
        TableName: tableName(),
        Key: { PK: share.PK, SK: share.SK },
        UpdateExpression: "SET revoked = :true",
        ExpressionAttributeValues: { ":true": true },
      }),
    );
    return null;
  },
  "GET /public/shares/{id}": async (ctx) => {
    const share = await getShare(ctx.params.id!);
    if (!share) throw new AppError("NOT_FOUND", "Không tìm thấy link");
    assertActive(share);
    const item = await getNode(share.userId, share.nodeId);
    if (!item || item.status !== "ready" || !item.storageKey)
      throw new AppError("NOT_FOUND", "Tệp không còn khả dụng");
    return {
      fileName: item.name,
      sizeBytes: item.sizeBytes ?? 0,
      mimeType: item.mimeType ?? "application/octet-stream",
      expiresAt: share.expiresAt,
      remainingDownloads:
        share.maxDownloads === null ? null : share.maxDownloads - share.downloadCount,
      requiresPassword: Boolean(share.passwordHash),
    };
  },
  "POST /public/shares/{id}/download": async (ctx) => {
    const share = await getShare(ctx.params.id!);
    if (!share) throw new AppError("NOT_FOUND", "Không tìm thấy link");
    assertActive(share);
    const body = z.object({ password: z.string().optional() }).parse(ctx.body ?? {});
    if (share.lockUntil && Date.parse(share.lockUntil) > Date.now())
      throw new AppError("SHARE_LOCKED", "Link đang bị khoá tạm thời");
    if (
      share.passwordHash &&
      (!body.password || !(await bcrypt.compare(body.password, share.passwordHash)))
    ) {
      const attempts = (share.failedAttempts ?? 0) + 1;
      await ddb().send(
        new UpdateCommand({
          TableName: tableName(),
          Key: { PK: share.PK, SK: share.SK },
          UpdateExpression: "SET failedAttempts = :a, lockUntil = :lock",
          ExpressionAttributeValues: {
            ":a": attempts >= 10 ? 0 : attempts,
            ":lock": attempts >= 10 ? new Date(Date.now() + 900000).toISOString() : null,
          },
        }),
      );
      throw new AppError("SHARE_PASSWORD_INVALID", "Mật khẩu không đúng");
    }
    const item = await getNode(share.userId, share.nodeId);
    if (!item?.storageKey || !item.location)
      throw new AppError("NOT_FOUND", "Tệp không còn khả dụng");
    const result = await ddb().send(
      new UpdateCommand({
        TableName: tableName(),
        Key: { PK: share.PK, SK: share.SK },
        UpdateExpression: "SET downloadCount = downloadCount + :one",
        ConditionExpression:
          "revoked = :false AND (maxDownloads = :null OR downloadCount < maxDownloads)",
        ExpressionAttributeValues: { ":one": 1, ":false": false, ":null": null },
        ReturnValues: "ALL_NEW",
      }),
    );
    void result;
    const adapter = getAdapter(item.location);
    return {
      url:
        adapter.publicUrl(item.storageKey) ??
        (await adapter.presignGet(item.storageKey, { expiresIn: 300, downloadName: item.name })),
      expiresAt: new Date(Date.now() + 300000).toISOString(),
    };
  },
});
