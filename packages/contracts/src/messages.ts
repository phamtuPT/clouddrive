// Thông điệp SQS (mục 5.3 của đặc tả).

/** Nơi lưu một đối tượng. */
export type Location = "s3" | "r2-public" | "r2-trash";

/** Minh (fn-transfer) gửi khi complete thành công với ảnh JPEG/PNG/WebP ≤ 20 MB. */
export type GenerateThumbnail = {
  type: "GENERATE_THUMBNAIL";
  nodeId: string;
  userId: string;
  location: Location;
  storageKey: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  requestedAt: string;
};

/**
 * Minh (fn-shares, fn-nodes, fn-trash) gửi khi đổi chế độ, đưa tệp công khai vào thùng rác hoặc khôi phục.
 * Worker chỉ chạy khi node.moving = true và node.location = from (mục 3.2).
 */
export type MoveStorage = {
  type: "MOVE_STORAGE";
  nodeId: string;
  userId: string;
  from: Location;
  to: Location;
  reason: "VISIBILITY" | "TRASH" | "RESTORE";
  requestedAt: string;
};

export type QueueMessage = GenerateThumbnail | MoveStorage;
