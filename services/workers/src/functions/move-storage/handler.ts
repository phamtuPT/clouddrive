// fn-move-worker (M6) — Tú, T13. Các bước (mục 3.2):
// 1. Đọc node. moving = false hoặc location ≠ from → việc đã xong: xoá bản cũ nếu còn, kết thúc.
// 2. Copy tệp + thumbnail sang kho đích (khác nhà cung cấp: stream; cùng R2: copyFrom).
// 3. Cập nhật location, storageKey, visibility, moving = false với điều kiện moving = true AND location = :from.
// 4. Xoá bản ở kho cũ.
// Powertools Idempotency (khoá type + nodeId + requestedAt) chặn chạy lại message đã xử lý xong.
import { IdempotencyConfig, makeIdempotent } from "@aws-lambda-powertools/idempotency";
import { DynamoDBPersistenceLayer } from "@aws-lambda-powertools/idempotency/dynamodb";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { Location, MoveStorage, Visibility } from "@clouddrive/contracts";
import { ddb, flag, keys, logger, tableName } from "@clouddrive/core";
import { getAdapter } from "@clouddrive/storage";
import { receiveCountOf, sqsHandler } from "../../lib/sqs";

type FileNode = {
  moving?: boolean;
  location?: Location;
  storageKey?: string;
  thumbnailKey?: string;
  mimeType?: string;
  visibility?: Visibility;
};

/**
 * Kho vật lý thật sự của một location. Khi R2 chưa bật, "r2-*" tạm nằm trên S3 (factory.ts),
 * nên chuyển giữa chúng chỉ là đổi metadata — copy rồi xoá "bản cũ" sẽ xoá mất chính tệp.
 */
export const physicalStore = (location: Location) =>
  location === "s3" || !flag("R2_ENABLED") ? "s3" : location;

/** Chế độ hiển thị sau khi chuyển: vào thùng rác thì giữ nguyên. */
export function visibilityAfter(to: Location, current?: Visibility): Visibility | undefined {
  if (to === "s3") return "private";
  if (to === "r2-public") return "public";
  return current;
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

/** Xoá các đối tượng ở kho cũ; không còn thì thôi. */
async function deleteFrom(location: Location, objectKeys: string[]) {
  const storage = getAdapter(location);
  await Promise.all(objectKeys.map((key) => storage.delete(key)));
}

/** Copy một đối tượng sang kho đích; trả false nếu nguồn không còn. */
async function copyObject(from: Location, to: Location, key: string, contentType: string) {
  const source = getAdapter(from);
  const dest = getAdapter(to);
  if (!(await source.head(key))) return false;
  if (physicalStore(from) !== "s3" && physicalStore(to) !== "s3") {
    await dest.copyFrom({ location: from, key }, key); // cùng R2: copy phía server
  } else {
    await dest.putStream(key, await source.getStream(key), contentType);
  }
  return true;
}

export async function moveStorage({ userId, nodeId, from, to, reason }: MoveStorage) {
  const node = await getNode(userId, nodeId);
  if (!node?.storageKey || !node.location) {
    logger.warn("Bỏ qua: node không còn hoặc không phải tệp", { nodeId });
    return;
  }
  const { storageKey, thumbnailKey } = node;
  const oldKeys = thumbnailKey ? [storageKey, thumbnailKey] : [storageKey];
  const samePhysical = physicalStore(from) === physicalStore(to);

  // Bước 1: đã xong từ lần chạy trước
  if (!node.moving || node.location !== from) {
    // Chỉ dọn bản cũ khi node đã nằm yên ở kho khác. Đang có lượt chuyển khác thì để nó tự lo.
    if (
      node.location !== from &&
      !node.moving &&
      physicalStore(node.location) !== physicalStore(from)
    ) {
      await deleteFrom(from, oldKeys);
    }
    logger.info("MOVE_STORAGE đã xử lý trước đó", { nodeId, from, to, location: node.location });
    return;
  }

  // Bước 2: copy tệp và thumbnail (ghi đè nếu đã có từ lần chạy dở)
  let keepThumbnail = Boolean(thumbnailKey);
  if (!samePhysical) {
    const contentType = node.mimeType ?? "application/octet-stream";
    if (!(await copyObject(from, to, storageKey, contentType))) {
      throw new Error(`Không thấy tệp ${storageKey} ở ${from} để chuyển`);
    }
    if (thumbnailKey) keepThumbnail = await copyObject(from, to, thumbnailKey, "image/webp");
  }

  // Bước 3: cập nhật metadata có điều kiện
  const visibility = visibilityAfter(to, node.visibility);
  const sets = ["#loc = :to", "storageKey = :key", "moving = :false", "updatedAt = :now"];
  if (visibility) sets.push("visibility = :vis");
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: tableName(),
        Key: { PK: keys.userPk(userId), SK: keys.nodeSk(nodeId) },
        UpdateExpression:
          `SET ${sets.join(", ")}` + (thumbnailKey && !keepThumbnail ? " REMOVE thumbnailKey" : ""),
        ConditionExpression: "moving = :true AND #loc = :from",
        ExpressionAttributeNames: { "#loc": "location" },
        ExpressionAttributeValues: {
          ":to": to,
          ":from": from,
          ":key": storageKey,
          ":true": true,
          ":false": false,
          ":now": new Date().toISOString(),
          ...(visibility ? { ":vis": visibility } : {}),
        },
      }),
    );
  } catch (err) {
    if (!isConditionFailed(err)) throw err;
    // Lượt khác đã hoàn tất trước: bản ở kho đích vẫn đúng, không xoá gì.
    logger.info("Node đã được cập nhật bởi lượt khác", { nodeId, from, to });
    return;
  }

  // Bước 4: xoá bản ở kho cũ
  if (!samePhysical) await deleteFrom(from, oldKeys);
  logger.info("Đã chuyển kho", { nodeId, from, to, reason, metadataOnly: samePhysical });
}

/** Lần nhận cuối trước khi message vào DLQ (khớp maxReceiveCount = 3 ở infra/modules/queues). */
export const MAX_RECEIVES = 3;

/**
 * Bỏ cuộc sau lần thử cuối: trả node về đúng trạng thái ở kho cũ (moving = false, chế độ theo kho cũ)
 * để người dùng không bị kẹt "Đang chuyển" mãi và có thể thử lại. Chỉ làm khi node vẫn đang chờ lượt này.
 */
export async function releaseStuckNode({ userId, nodeId, from }: MoveStorage): Promise<void> {
  const visibility = visibilityAfter(from);
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: tableName(),
        Key: { PK: keys.userPk(userId), SK: keys.nodeSk(nodeId) },
        UpdateExpression:
          "SET moving = :false, updatedAt = :now" + (visibility ? ", visibility = :vis" : ""),
        ConditionExpression: "moving = :true AND #loc = :from",
        ExpressionAttributeNames: { "#loc": "location" },
        ExpressionAttributeValues: {
          ":false": false,
          ":true": true,
          ":from": from,
          ":now": new Date().toISOString(),
          ...(visibility ? { ":vis": visibility } : {}),
        },
      }),
    );
    logger.warn("Bỏ cuộc chuyển kho, trả node về kho cũ", { nodeId, from });
  } catch (err) {
    if (!isConditionFailed(err)) throw err;
  }
}

const idempotencyConfig = new IdempotencyConfig({
  eventKeyJmesPath: "[type, nodeId, requestedAt]",
  expiresAfterSeconds: 24 * 60 * 60,
});

// Lưu chung bảng chính: PK cố định, SK = hash của khoá; TTL dọn bản ghi sau 1 ngày.
let idempotentMove: ((message: MoveStorage) => Promise<void>) | undefined;
function getIdempotentMove() {
  idempotentMove ??= makeIdempotent(moveStorage, {
    persistenceStore: new DynamoDBPersistenceLayer({
      tableName: tableName(),
      keyAttr: "PK",
      sortKeyAttr: "SK",
      staticPkValue: "IDEMPOTENCY#move-storage",
      expiryAttr: "ttl",
    }),
    config: idempotencyConfig,
  });
  return idempotentMove;
}

export const handler = sqsHandler("MOVE_STORAGE", async (message, record, context) => {
  if (context) idempotencyConfig.registerLambdaContext(context);
  try {
    await getIdempotentMove()(message);
  } catch (err) {
    if (receiveCountOf(record) >= MAX_RECEIVES)
      await releaseStuckNode(message).catch((releaseErr: unknown) =>
        logger.error("Không trả được node về kho cũ", {
          nodeId: message.nodeId,
          error: releaseErr as Error,
        }),
      );
    throw err;
  }
});
