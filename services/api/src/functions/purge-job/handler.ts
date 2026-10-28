// fn-purge-job (M5) — Minh, T11.
// Gọi bởi: EventBridge Scheduler 02:00 Asia/Ho_Chi_Minh, hoặc fn-trash gọi bất đồng bộ với { nodeId } khi xoá vĩnh viễn.
// Việc cần làm: xoá mục thùng rác quá 30 ngày (GSI2 JOB#PURGE), dọn upload pending quá 24 giờ (GSI2 JOB#PENDING),
// trả lại dung lượng, xoá link chia sẻ của node bị xoá.
import { logger, queryJobs, deleteNode, decrementUsed, releaseReservation } from "@clouddrive/core";
import { getAdapter } from "@clouddrive/storage";

export type PurgeEvent = { nodeId?: string; userId?: string; now?: string };

export const handler = async (event: PurgeEvent = {}): Promise<{ purged: number }> => {
  const now = event.now ?? new Date().toISOString();
  let purged = 0;
  const jobs = event.nodeId ? [] : await queryJobs("JOB#PURGE", now);
  const selected = event.nodeId ? [] : jobs;
  for (const item of selected) {
    const userId = item.PK?.split("#")[1];
    if (!userId) continue;
    if (item.storageKey && item.location) await getAdapter(item.location).delete(item.storageKey);
    if (item.sizeBytes) await decrementUsed(userId, item.sizeBytes);
    await deleteNode(userId, item.id);
    purged += 1;
  }
  const pending = event.nodeId
    ? []
    : await queryJobs("JOB#PENDING", new Date(Date.now() - 86400000).toISOString());
  for (const item of pending) {
    const userId = item.PK?.split("#")[1];
    if (!userId) continue;
    if (item.uploadId && item.storageKey && item.location)
      await getAdapter(item.location).abortMultipart(item.storageKey, item.uploadId);
    await releaseReservation(userId, item.reservedBytes ?? item.sizeBytes ?? 0);
    await deleteNode(userId, item.id);
    purged += 1;
  }
  logger.info("purge-job hoàn tất", { purged });
  return { purged };
};
