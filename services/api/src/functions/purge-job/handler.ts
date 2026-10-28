// fn-purge-job (M5) — Minh, T11.
// Gọi bởi: EventBridge Scheduler 02:00 Asia/Ho_Chi_Minh, hoặc fn-trash gọi bất đồng bộ với { nodeId } khi xoá vĩnh viễn.
// Việc cần làm: xoá mục thùng rác quá 30 ngày (GSI2 JOB#PURGE), dọn upload pending quá 24 giờ (GSI2 JOB#PENDING),
// trả lại dung lượng, xoá link chia sẻ của node bị xoá.
import { DeleteCommand } from "@aws-sdk/lib-dynamodb";
import {
  ddb,
  decrementUsed,
  deleteNode,
  getNode,
  keys,
  listChildren,
  logger,
  queryGsi1Page,
  queryJobs,
  releaseReservation,
  tableName,
  type NodeItem,
} from "@clouddrive/core";
import { getAdapter, objectKeys } from "@clouddrive/storage";

export type PurgeEvent = { nodeId?: string; userId?: string; now?: string };

const ownerOf = (item: NodeItem) => item.PK?.slice(keys.userPk("").length);

/** Xoá mọi link chia sẻ trỏ tới một tệp. */
async function deleteShares(userId: string, nodeId: string): Promise<void> {
  let cursor: string | undefined;
  do {
    const page = await queryGsi1Page<{ PK: string; SK: string; nodeId: string }>(
      keys.sharesGsi1Pk(userId),
      100,
      cursor,
    );
    for (const share of page.items.filter((s) => s.nodeId === nodeId))
      await ddb().send(
        new DeleteCommand({ TableName: tableName(), Key: { PK: share.PK, SK: share.SK } }),
      );
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
}

/** Xoá vĩnh viễn một node; với thư mục thì xoá cả cây con (con không tự vào thùng rác). */
export async function purgeTree(userId: string, item: NodeItem): Promise<number> {
  let purged = 0;
  if (item.type === "folder") {
    let cursor: string | undefined;
    do {
      const page = await listChildren(userId, item.id, 100, cursor);
      for (const child of page.items) purged += await purgeTree(userId, child);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
  } else if (item.storageKey && item.location) {
    const adapter = getAdapter(item.location);
    if (item.status === "pending" && item.uploadId)
      await adapter.abortMultipart(item.storageKey, item.uploadId);
    else await adapter.delete(item.storageKey);
    await adapter.delete(objectKeys.thumbnail(item.id));
    // Còn mục JOB#PENDING nghĩa là upload chưa complete: chỉ có phần giữ chỗ, chưa tính vào usedBytes
    if (item.GSI2PK === keys.pendingGsi2Pk()) {
      if (item.status === "pending")
        await releaseReservation(userId, item.reservedBytes ?? item.sizeBytes ?? 0);
    } else if (item.sizeBytes) await decrementUsed(userId, item.sizeBytes);
    await deleteShares(userId, item.id);
  }
  await deleteNode(userId, item.id);
  return purged + 1;
}

/** Chạy từng việc riêng: một node lỗi không làm dừng cả lượt dọn. */
async function purgeEach(items: NodeItem[]): Promise<number> {
  let purged = 0;
  for (const item of items) {
    const userId = ownerOf(item);
    if (!userId) continue;
    try {
      purged += await purgeTree(userId, item);
    } catch (error) {
      logger.error("purge-job: không xoá được node", { nodeId: item.id, userId, error });
    }
  }
  return purged;
}

export const handler = async (event: PurgeEvent = {}): Promise<{ purged: number }> => {
  if (event.nodeId) {
    if (!event.userId) throw new Error("purge-job: thiếu userId khi xoá theo nodeId");
    const item = await getNode(event.userId, event.nodeId);
    // Chỉ xoá mục đang ở thùng rác — có thể người dùng đã khôi phục trước khi job chạy
    const purged = item?.status === "trashed" ? await purgeTree(event.userId, item) : 0;
    logger.info("purge-job hoàn tất", { purged, nodeId: event.nodeId });
    return { purged };
  }
  const now = event.now ?? new Date().toISOString();
  const pendingBefore = new Date(Date.parse(now) - 86400000).toISOString();
  const purged =
    (await purgeEach(await queryJobs(keys.purgeGsi2Pk(), now))) +
    (await purgeEach(await queryJobs(keys.pendingGsi2Pk(), pendingBefore)));
  logger.info("purge-job hoàn tất", { purged });
  return { purged };
};
