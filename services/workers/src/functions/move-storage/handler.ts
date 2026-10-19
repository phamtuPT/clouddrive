// fn-move-worker (M6) — Tú, T13. Các bước (mục 3.2):
// 1. Đọc node. moving = false hoặc location ≠ from → việc đã xong: xoá bản cũ nếu còn, kết thúc.
// 2. Copy tệp + thumbnail sang kho đích (khác nhà cung cấp: stream; cùng R2: copyFrom).
// 3. Cập nhật location, storageKey, visibility, moving = false với điều kiện moving = true AND location = :from.
// 4. Xoá bản ở kho cũ.
import { sqsHandler } from "../../lib/sqs";

export const handler = sqsHandler("MOVE_STORAGE", async (message) => {
  throw new Error(
    `move-storage worker chưa được cài đặt (T13), node ${message.nodeId} ${message.from}→${message.to}`,
  );
});
