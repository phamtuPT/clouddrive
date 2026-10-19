// fn-thumbnail-worker (M6) — Tú, T10.
// Nhận GENERATE_THUMBNAIL → đọc ảnh từ kho → sharp resize WebP rộng 200 px → ghi t/{nodeId}.webp
// → cập nhật thumbnailKey với điều kiện storageKey = :key (mục 4.1). sharp lấy từ Lambda layer.
import { sqsHandler } from "../../lib/sqs";

export const handler = sqsHandler("GENERATE_THUMBNAIL", async (message) => {
  // Chưa cài đặt: ném lỗi để message được gửi lại / vào DLQ thay vì bị bỏ qua âm thầm.
  throw new Error(`thumbnail worker chưa được cài đặt (T10), node ${message.nodeId}`);
});
