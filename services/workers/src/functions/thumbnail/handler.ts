// fn-thumbnail-worker (M6) — Tú, T10.
// Nhận GENERATE_THUMBNAIL → đọc ảnh từ kho → sharp resize WebP rộng 200 px → ghi t/{nodeId}.webp
// → cập nhật thumbnailKey với điều kiện storageKey = :key (mục 4.1). sharp lấy từ Lambda layer.
// Luôn đọc node mới nhất thay vì tin location/storageKey trong message: tệp có thể đã bị chuyển kho.
import { Readable } from "node:stream";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { THUMBNAIL_MAX_SOURCE, THUMBNAIL_WIDTH, type Location } from "@clouddrive/contracts";
import { ddb, keys, logger, tableName } from "@clouddrive/core";
import { getAdapter, objectKeys } from "@clouddrive/storage";
import sharp from "sharp";
import { sqsHandler } from "../../lib/sqs";

/** Số lần đọc lại node khi tệp bị chuyển kho giữa chừng. */
const MAX_ATTEMPTS = 3;

type FileNode = {
  status?: string;
  moving?: boolean;
  location?: Location;
  storageKey?: string;
  sizeBytes?: number;
  thumbnailKey?: string;
};

/** Đọc hết stream vào bộ nhớ; quá `limit` byte thì dừng để sharp không hết RAM. */
export async function readLimited(stream: Readable, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    size += buf.length;
    if (size > limit) {
      stream.destroy();
      throw new Error(`Ảnh lớn hơn ${limit} byte`);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

/** WebP rộng THUMBNAIL_WIDTH px, giữ tỉ lệ, xoay theo EXIF, không phóng to ảnh nhỏ. */
export function renderThumbnail(image: Buffer): Promise<Buffer> {
  return sharp(image, { failOn: "error" })
    .rotate()
    .resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
}

const isConditionFailed = (err: unknown) =>
  (err as { name?: string }).name === "ConditionalCheckFailedException";

async function getNode(userId: string, nodeId: string): Promise<FileNode | undefined> {
  const { Item } = await ddb().send(
    new GetCommand({
      TableName: tableName(),
      Key: { PK: keys.userPk(userId), SK: keys.nodeSk(nodeId) },
      ConsistentRead: true,
    }),
  );
  return Item as FileNode | undefined;
}

export const handler = sqsHandler("GENERATE_THUMBNAIL", async ({ userId, nodeId }) => {
  const thumbKey = objectKeys.thumbnail(nodeId);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const node = await getNode(userId, nodeId);
    if (!node || !node.location || !node.storageKey) {
      logger.warn("Bỏ qua thumbnail: node không còn hoặc chưa có tệp", { nodeId });
      return;
    }
    if (node.thumbnailKey) return; // đã làm ở lần chạy trước
    if ((node.sizeBytes ?? 0) > THUMBNAIL_MAX_SOURCE) {
      logger.warn("Bỏ qua thumbnail: ảnh quá lớn", { nodeId, sizeBytes: node.sizeBytes });
      return;
    }
    // Đang chuyển kho: ném lỗi để SQS gửi lại sau, khi tệp đã nằm yên ở kho mới.
    if (node.moving) throw new Error(`Node ${nodeId} đang chuyển kho, thử lại sau`);

    const { location, storageKey } = node;
    const storage = getAdapter(location);
    const image = await readLimited(await storage.getStream(storageKey), THUMBNAIL_MAX_SOURCE);
    const thumbnail = await renderThumbnail(image);
    await storage.putStream(thumbKey, Readable.from(thumbnail), "image/webp");

    try {
      await ddb().send(
        new UpdateCommand({
          TableName: tableName(),
          Key: { PK: keys.userPk(userId), SK: keys.nodeSk(nodeId) },
          UpdateExpression: "SET thumbnailKey = :thumb",
          ConditionExpression:
            "storageKey = :key AND #loc = :loc AND (attribute_not_exists(moving) OR moving = :false)",
          ExpressionAttributeNames: { "#loc": "location" },
          ExpressionAttributeValues: {
            ":thumb": thumbKey,
            ":key": storageKey,
            ":loc": location,
            ":false": false,
          },
        }),
      );
      logger.info("Đã tạo thumbnail", { nodeId, location, bytes: thumbnail.length });
      return;
    } catch (err) {
      if (!isConditionFailed(err)) throw err;
      // Tệp vừa bị chuyển kho / xoá: dọn thumbnail ở kho cũ rồi đọc lại node, làm lại từ vị trí mới.
      await storage.delete(thumbKey).catch((cleanupErr: unknown) => {
        logger.warn("Không xoá được thumbnail ở kho cũ", { nodeId, location, error: cleanupErr });
      });
      logger.info("Node đổi vị trí khi đang tạo thumbnail, làm lại", { nodeId, attempt });
    }
  }

  throw new Error(`Node ${nodeId} đổi vị trí liên tục, bỏ cuộc sau ${MAX_ATTEMPTS} lần`);
});
