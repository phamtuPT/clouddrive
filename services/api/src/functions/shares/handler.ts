// fn-shares (M4) — Minh, T09. Route khớp với các operation có x-cd-module: shares trong openapi.yaml.
import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { SHARE_TTL_GRACE_DAYS } from "@clouddrive/contracts";
import {
  AppError,
  createRouter,
  ddb,
  getNode,
  isReachable,
  pageLimit,
  queryGsi1Page,
  tableName,
  toNode,
  updateNode,
  keys,
  sendMessage,
  env,
  type NodeItem,
} from "@clouddrive/core";
import { getAdapter } from "@clouddrive/storage";
import { present, publicLink } from "../../domain/files";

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
  /** Epoch giây — thuộc tính TTL của bảng */
  ttl?: number;
};
const shareView = (share: ShareItem) => ({
  id: share.id,
  nodeId: share.nodeId,
  fileName: share.fileName,
  // SHARE_BASE_URL đã gồm "/s" (xem packages/contracts/env.md)
  link: `${env("SHARE_BASE_URL").replace(/\/$/, "")}/${share.id}`,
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
/** Tệp của link vẫn tải được: chưa vào thùng rác (kể cả thư mục cha), không đang chuyển kho. */
const sharedFile = async (share: ShareItem): Promise<NodeItem> => {
  const item = await getNode(share.userId, share.nodeId);
  if (!item || !item.storageKey || !item.location || !(await isReachable(share.userId, item)))
    throw new AppError("NOT_FOUND", "Tệp không còn khả dụng");
  return item;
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
    if (!item || item.type !== "file" || !(await isReachable(userId, item)))
      throw new AppError("NOT_FOUND", "Không tìm thấy tệp");
    const body = visibility.parse(ctx.body);
    if (item.moving) throw new AppError("NODE_BUSY", "Tệp đang được chuyển kho");
    if (item.visibility === body.visibility) return present(item);
    if (item.sizeBytes && item.sizeBytes > 200 * 1024 * 1024)
      throw new AppError("VISIBILITY_SIZE_LIMIT", "Tệp quá lớn để đổi chế độ");
    const updated = await updateNode(userId, item.id, {
      visibility: body.visibility,
      moving: true,
      updatedAt: new Date().toISOString(),
    });
    const from = item.location ?? (item.visibility === "public" ? "r2-public" : "s3");
    const to = body.visibility === "public" ? "r2-public" : "s3";
    try {
      await sendMessage(env("MOVE_QUEUE_URL"), {
        type: "MOVE_STORAGE",
        nodeId: item.id,
        userId,
        from,
        to,
        reason: "VISIBILITY",
        requestedAt: new Date().toISOString(),
      });
    } catch (error) {
      // Không gửi được việc chuyển kho thì trả node về như cũ, tránh kẹt moving = true
      await updateNode(userId, item.id, { visibility: item.visibility, moving: false });
      throw error;
    }
    return toNode(updated);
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
      // DynamoDB tự xoá link đã hết hạn sau SHARE_TTL_GRACE_DAYS ngày (vẫn kịp báo "hết hạn" cho người nhận)
      ...(expiresAt
        ? { ttl: Math.floor(Date.parse(expiresAt) / 1000) + SHARE_TTL_GRACE_DAYS * 86400 }
        : {}),
    };
    await ddb().send(new PutCommand({ TableName: tableName(), Item: share }));
    return shareView(share);
  },
  "GET /shares": async (ctx) => {
    const userId = uid(ctx);
    const page = await queryGsi1Page<ShareItem>(
      keys.sharesGsi1Pk(userId),
      pageLimit(ctx.query.limit),
      ctx.query.cursor,
    );
    return { items: page.items.map(shareView), nextCursor: page.nextCursor };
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
    const item = await sharedFile(share);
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
    if (share.passwordHash && !body.password)
      throw new AppError("SHARE_PASSWORD_REQUIRED", "Link cần mật khẩu");
    if (share.passwordHash && !(await bcrypt.compare(body.password!, share.passwordHash))) {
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
    const item = await sharedFile(share);
    if (item.moving) throw new AppError("NODE_BUSY", "Tệp đang được chuyển kho");
    try {
      await ddb().send(
        new UpdateCommand({
          TableName: tableName(),
          Key: { PK: share.PK, SK: share.SK },
          UpdateExpression:
            "SET downloadCount = downloadCount + :one REMOVE failedAttempts, lockUntil",
          ConditionExpression:
            "revoked = :false AND (attribute_not_exists(maxDownloads) OR attribute_type(maxDownloads, :nullType) OR downloadCount < maxDownloads)",
          ExpressionAttributeValues: { ":one": 1, ":false": false, ":nullType": "NULL" },
        }),
      );
    } catch (error) {
      // Hai người tải cùng lúc lượt cuối, hoặc link vừa bị thu hồi
      if ((error as { name?: string }).name === "ConditionalCheckFailedException")
        throw new AppError("SHARE_EXHAUSTED", "Link đã hết lượt tải");
      throw error;
    }
    const adapter = getAdapter(item.location!);
    return {
      url:
        publicLink(item, item.storageKey!) ??
        (await adapter.presignGet(item.storageKey!, { expiresIn: 300, downloadName: item.name })),
      expiresAt: new Date(Date.now() + 300000).toISOString(),
    };
  },
});
