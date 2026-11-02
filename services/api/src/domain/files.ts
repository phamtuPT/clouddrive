// Nghiệp vụ tệp dùng chung giữa các hàm API: URL hiển thị, duyệt cây con, gửi việc cho worker (mục 3.2, 4.1).
import {
  MAX_TREE_NODES,
  THUMBNAIL_MAX_SOURCE,
  THUMBNAIL_URL_TTL_SECONDS,
  type Location,
  type MoveStorage,
  type Node,
} from "@clouddrive/contracts";
import {
  AppError,
  env,
  listChildren,
  logger,
  sendMessage,
  toNode,
  updateNode,
  type NodeItem,
} from "@clouddrive/core";
import { getAdapter } from "@clouddrive/storage";

const THUMBNAIL_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type ThumbnailType = (typeof THUMBNAIL_TYPES)[number];

/**
 * Link công khai kèm ?v=<lần cập nhật> của node. CDN của tên miền riêng (files.*) tự lưu cả câu trả lời
 * 404 trong vài phút (R2 không cho gắn Cache-Control vào 404): vào thùng rác rồi khôi phục thì link cũ
 * vẫn 404 một lúc. Mỗi lần chuyển kho / khôi phục updatedAt đổi nên link mới không trúng bản 404 cũ.
 */
export function publicLink(item: NodeItem, key: string): string | null {
  if (!item.location) return null;
  const url = getAdapter(item.location).publicUrl(key);
  if (!url) return null;
  const version = Math.floor(Date.parse(item.updatedAt) / 1000);
  return Number.isFinite(version) ? `${url}?v=${version}` : url;
}

/**
 * Node cho client, kèm publicUrl (tệp công khai đã sẵn sàng, nằm ở R2 public) và thumbnailUrl
 * (link công khai nếu kho public, không thì presigned). Đang chuyển kho thì chưa có URL nào.
 */
export async function present(item: NodeItem): Promise<Node> {
  const node = toNode(item);
  if (item.type !== "file" || !item.location || item.moving)
    return { ...node, publicUrl: null, thumbnailUrl: null };
  const adapter = getAdapter(item.location);
  const publicUrl =
    item.status === "ready" && item.storageKey ? publicLink(item, item.storageKey) : null;
  const thumbnailUrl = item.thumbnailKey
    ? (publicLink(item, item.thumbnailKey) ??
      (await adapter.presignGet(item.thumbnailKey, { expiresIn: THUMBNAIL_URL_TTL_SECONDS })))
    : null;
  return { ...node, publicUrl, thumbnailUrl };
}

/** Mọi node con cháu của một thư mục (không gồm mục đã vào thùng rác riêng). */
export async function descendants(userId: string, folderId: string): Promise<NodeItem[]> {
  const found: NodeItem[] = [];
  const folders = [folderId];
  while (folders.length) {
    const parentId = folders.shift()!;
    let cursor: string | undefined;
    do {
      const page = await listChildren(userId, parentId, 100, cursor);
      for (const child of page.items) {
        found.push(child);
        if (found.length > MAX_TREE_NODES)
          throw new AppError("TREE_TOO_LARGE", `Thư mục có hơn ${MAX_TREE_NODES} mục`);
        if (child.type === "folder") folders.push(child.id);
      }
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
  }
  return found;
}

/**
 * Các tệp (chính node, hoặc mọi tệp trong cây nếu là thư mục) đang nằm ở `location`.
 * Có tệp nào đang chuyển kho thì từ chối, tránh hai lượt chuyển chồng nhau.
 */
export async function filesAt(
  userId: string,
  item: NodeItem,
  location: Location,
): Promise<NodeItem[]> {
  const nodes = item.type === "folder" ? await descendants(userId, item.id) : [item];
  const files = nodes.filter((node) => node.type === "file");
  if (files.some((file) => file.moving))
    throw new AppError("NODE_BUSY", "Có tệp đang được chuyển kho, thử lại sau");
  return files.filter((file) => file.status === "ready" && file.location === location);
}

/** Đặt moving = true rồi gửi MOVE_STORAGE; gửi lỗi thì trả moving về false. */
export async function requestMove(
  userId: string,
  file: NodeItem,
  to: Location,
  reason: MoveStorage["reason"],
): Promise<void> {
  const from = file.location!;
  await updateNode(userId, file.id, { moving: true });
  try {
    await sendMessage(env("MOVE_QUEUE_URL"), {
      type: "MOVE_STORAGE",
      nodeId: file.id,
      userId,
      from,
      to,
      reason,
      requestedAt: new Date().toISOString(),
    });
  } catch (error) {
    await updateNode(userId, file.id, { moving: false });
    throw error;
  }
}

/** Chuyển kho cho nhiều tệp (vào / ra thùng rác); một tệp lỗi không chặn các tệp khác. */
export async function moveAll(
  userId: string,
  files: NodeItem[],
  to: Location,
  reason: MoveStorage["reason"],
): Promise<void> {
  const results = await Promise.allSettled(
    files.map((file) => requestMove(userId, file, to, reason)),
  );
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length)
    logger.error("Không gửi được MOVE_STORAGE", {
      reason,
      failed: failed.length,
      total: files.length,
      error: (failed[0] as PromiseRejectedResult).reason as Error,
    });
}

/** Sau khi complete: ảnh JPEG/PNG/WebP ≤ 20 MB thì nhờ worker tạo thumbnail. Lỗi gửi chỉ ghi log. */
export async function requestThumbnail(userId: string, file: NodeItem): Promise<void> {
  const mimeType = file.mimeType as ThumbnailType | undefined;
  if (!mimeType || !THUMBNAIL_TYPES.includes(mimeType)) return;
  if (!file.location || !file.storageKey || (file.sizeBytes ?? 0) > THUMBNAIL_MAX_SOURCE) return;
  try {
    await sendMessage(env("THUMBNAIL_QUEUE_URL"), {
      type: "GENERATE_THUMBNAIL",
      nodeId: file.id,
      userId,
      location: file.location,
      storageKey: file.storageKey,
      mimeType,
      requestedAt: new Date().toISOString(),
    });
  } catch (error) {
    logger.warn("Không gửi được GENERATE_THUMBNAIL", { nodeId: file.id, error: error as Error });
  }
}
