// fn-transfer (M3) — Minh, T06. Route khớp với các operation có x-cd-module: transfer trong openapi.yaml.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { MAX_FILE_SIZE, PART_SIZE } from "@clouddrive/contracts";
import {
  AppError,
  assertFolder,
  createRouter,
  deleteNode,
  getNode,
  putNode,
  updateNode,
  reserveQuota,
  releaseReservation,
  commitReservation,
  keys,
  type NodeItem,
} from "@clouddrive/core";
import { PUBLIC_CACHE_CONTROL, getAdapter, locationFor, objectKeys } from "@clouddrive/storage";
import { present, publicLink, requestThumbnail } from "../../domain/files";

const request = z.object({
  name: z.string().trim().min(1).max(255),
  sizeBytes: z.number().int().nonnegative().max(MAX_FILE_SIZE),
  mimeType: z.string().min(1).max(255),
  parentId: z.string().nullable(),
  visibility: z.enum(["public", "private"]),
});
const partsRequest = z.object({
  partNumbers: z.array(z.number().int().min(1).max(10000)).optional(),
});
const userId = (ctx: { caller: { userId: string } | null }) => {
  if (!ctx.caller) throw new AppError("UNAUTHORIZED");
  return ctx.caller.userId;
};
const find = async (uid: string, id: string) => {
  const item = await getNode(uid, id);
  if (!item || item.type !== "file") throw new AppError("NOT_FOUND", "Không tìm thấy tệp");
  if (item.status === "trashed") throw new AppError("NOT_FOUND", "Tệp đang ở thùng rác");
  return item;
};
const expires = () => new Date(Date.now() + 900000).toISOString();

export const handler = createRouter({
  "POST /files/upload-url": async (ctx) => {
    const uid = userId(ctx);
    const body = request.parse(ctx.body);
    await assertFolder(uid, body.parentId);
    await reserveQuota(uid, body.sizeBytes);
    const id = randomUUID();
    const createdAt = new Date().toISOString();
    const location = locationFor(body.visibility);
    const key = objectKeys.file(id, body.name);
    const adapter = getAdapter(location);
    const item: NodeItem = {
      id,
      type: "file",
      name: body.name,
      parentId: body.parentId,
      status: "pending",
      moving: false,
      sizeBytes: body.sizeBytes,
      mimeType: body.mimeType,
      visibility: body.visibility,
      publicUrl: null,
      thumbnailUrl: null,
      createdAt,
      updatedAt: createdAt,
      storageKey: key,
      location,
      reservedBytes: body.sizeBytes,
      GSI2PK: keys.pendingGsi2Pk(),
      GSI2SK: keys.pendingGsi2Sk(createdAt, uid, id),
      GSI1PK: keys.childrenGsi1Pk(uid, body.parentId),
      GSI1SK: keys.childrenGsi1Sk("file", body.name, id),
    };
    try {
      await putNode(uid, item);
    } catch (error) {
      await releaseReservation(uid, body.sizeBytes);
      throw error;
    }
    if (body.sizeBytes <= 100 * 1024 * 1024) {
      return {
        fileId: id,
        mode: "single" as const,
        url: await adapter.presignPut(key, { contentType: body.mimeType, expiresIn: 900 }),
        // Bucket công khai: Cache-Control đã được ký vào URL nên client phải gửi đúng header này
        headers: {
          "Content-Type": body.mimeType,
          ...(location === "r2-public" ? { "Cache-Control": PUBLIC_CACHE_CONTROL } : {}),
        },
        expiresAt: expires(),
      };
    }
    const uploadId = await adapter.createMultipart(key, body.mimeType);
    await updateNode(uid, id, { uploadId });
    const partCount = Math.ceil(body.sizeBytes / PART_SIZE);
    const parts = await Promise.all(
      Array.from({ length: partCount }, (_, index) =>
        adapter
          .presignPart(key, uploadId, index + 1, 900)
          .then((url) => ({ partNumber: index + 1, url })),
      ),
    );
    return {
      fileId: id,
      mode: "multipart" as const,
      partSize: PART_SIZE,
      partCount,
      parts,
      headers: {},
      expiresAt: expires(),
    };
  },
  "POST /files/{id}/parts": async (ctx) => {
    const uid = userId(ctx);
    const item = await find(uid, ctx.params.id!);
    if (!item.uploadId || !item.storageKey || !item.location)
      throw new AppError("UPLOAD_INCOMPLETE", "Đây không phải upload multipart");
    const body = partsRequest.parse(ctx.body ?? {});
    const adapter = getAdapter(item.location);
    const uploaded = await adapter.listParts(item.storageKey, item.uploadId);
    const requested =
      body.partNumbers ??
      Array.from({ length: Math.ceil((item.sizeBytes ?? 0) / PART_SIZE) }, (_, index) => index + 1);
    const uploadedNumbers = new Set(uploaded.map((part) => part.partNumber));
    const parts = await Promise.all(
      requested
        .filter((part) => !uploadedNumbers.has(part))
        .map(async (partNumber) => ({
          partNumber,
          url: await adapter.presignPart(item.storageKey!, item.uploadId!, partNumber, 900),
        })),
    );
    return { uploaded, parts, expiresAt: expires() };
  },
  "DELETE /files/{id}/upload": async (ctx) => {
    const uid = userId(ctx);
    const item = await find(uid, ctx.params.id!);
    if (item.status !== "pending") return null;
    if (item.storageKey && item.location) {
      const adapter = getAdapter(item.location);
      if (item.uploadId) await adapter.abortMultipart(item.storageKey, item.uploadId);
      // upload single có thể đã PUT xong đối tượng trước khi bị huỷ
      else await adapter.delete(item.storageKey);
    }
    // Xoá hẳn node (kể cả mục JOB#PENDING trên GSI2) để purge-job không trả quota lần nữa
    await deleteNode(uid, item.id);
    await releaseReservation(uid, item.reservedBytes ?? item.sizeBytes ?? 0);
    return null;
  },
  "POST /files/{id}/complete": async (ctx) => {
    const uid = userId(ctx);
    const item = await find(uid, ctx.params.id!);
    if (item.status === "ready") return present(item);
    if (!item.storageKey || !item.location)
      throw new AppError("UPLOAD_INCOMPLETE", "Upload thiếu thông tin kho");
    const adapter = getAdapter(item.location);
    // Đối tượng đã ghép xong (request trước đã CompleteMultipartUpload) thì bỏ qua bước ghép
    const assembled = await adapter.head(item.storageKey);
    if (item.uploadId && !assembled) {
      const uploaded = await adapter.listParts(item.storageKey, item.uploadId);
      const expected = Math.ceil((item.sizeBytes ?? 0) / PART_SIZE);
      if (uploaded.length < expected)
        throw new AppError("UPLOAD_INCOMPLETE", "Chưa đủ các phần tải lên");
      await adapter.completeMultipart(
        item.storageKey,
        item.uploadId,
        uploaded.map(({ partNumber, etag }) => ({ partNumber, etag })),
      );
    }
    const head = await adapter.head(item.storageKey);
    if (!head) throw new AppError("UPLOAD_INCOMPLETE", "Không tìm thấy đối tượng đã tải lên");
    if (head.size !== item.sizeBytes)
      throw new AppError("SIZE_MISMATCH", "Kích thước tệp không khớp", {
        expected: item.sizeBytes,
        actual: head.size,
      });
    // Chuyển pending → ready đúng một lần TRƯỚC khi cộng quota: hai lần bấm complete cùng lúc thì
    // lượt thua chỉ trả node đã sẵn sàng, không cộng dung lượng lần hai.
    let ready: NodeItem;
    try {
      ready = await updateNode(
        uid,
        item.id,
        {
          status: "ready",
          reservedBytes: 0,
          uploadId: undefined,
          updatedAt: new Date().toISOString(),
          GSI2PK: undefined,
          GSI2SK: undefined,
        },
        { expectStatus: "pending" },
      );
    } catch (error) {
      if ((error as { name?: string }).name !== "ConditionalCheckFailedException") throw error;
      return present(await find(uid, item.id));
    }
    try {
      await commitReservation(uid, item.reservedBytes ?? item.sizeBytes ?? 0, head.size);
    } catch (error) {
      // Không cộng được quota: trả node về pending để có thể complete lại
      await updateNode(uid, item.id, {
        status: "pending",
        reservedBytes: item.reservedBytes,
        uploadId: item.uploadId,
        GSI2PK: item.GSI2PK,
        GSI2SK: item.GSI2SK,
      }).catch(() => undefined);
      throw error;
    }
    await requestThumbnail(uid, ready);
    return present(ready);
  },
  "GET /files/{id}/download-url": async (ctx) => {
    const uid = userId(ctx);
    const item = await find(uid, ctx.params.id!);
    if (item.moving) throw new AppError("NODE_BUSY", "Tệp đang được chuyển kho");
    if (!item.storageKey || !item.location) throw new AppError("NOT_FOUND", "Tệp chưa sẵn sàng");
    const url =
      publicLink(item, item.storageKey) ??
      (await getAdapter(item.location).presignGet(item.storageKey, {
        expiresIn: 300,
        // xem trực tiếp (?inline=true): không gắn Content-Disposition attachment để PDF/ảnh hiện trong trình duyệt
        downloadName: ctx.query.inline === "true" ? undefined : item.name,
      }));
    return { url, expiresAt: new Date(Date.now() + 300000).toISOString() };
  },
});
