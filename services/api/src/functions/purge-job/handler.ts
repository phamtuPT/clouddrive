// fn-purge-job (M5) — Minh, T11.
// Gọi bởi: EventBridge Scheduler 02:00 Asia/Ho_Chi_Minh, hoặc fn-trash gọi bất đồng bộ với { nodeId } khi xoá vĩnh viễn.
// Việc cần làm: xoá mục thùng rác quá 30 ngày (GSI2 JOB#PURGE), dọn upload pending quá 24 giờ (GSI2 JOB#PENDING),
// trả lại dung lượng, xoá link chia sẻ của node bị xoá.
import { logger } from "@clouddrive/core";

export type PurgeEvent = { nodeId?: string; userId?: string; now?: string };

export const handler = async (event: PurgeEvent = {}): Promise<{ purged: number }> => {
  logger.warn("purge-job chưa được cài đặt (T11)", { event });
  return { purged: 0 };
};
