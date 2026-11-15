import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { DEFAULT_QUOTA_BYTES, type Node, type NodeType } from "@clouddrive/contracts";
import { ddb, tableName } from "../ddb";
import { AppError } from "../errors";
import { keys, nameKey, GSI1, GSI2 } from "../keys";

export type NodeItem = Node & {
  PK?: string;
  SK?: string;
  GSI1PK?: string;
  GSI1SK?: string;
  GSI2PK?: string;
  GSI2SK?: string;
  storageKey?: string;
  /** Do worker thumbnail ghi; API đổi thành thumbnailUrl khi trả cho client. */
  thumbnailKey?: string;
  location?: "s3" | "r2-public" | "r2-trash";
  uploadId?: string;
  reservedBytes?: number;
  trashedAt?: string;
  purgeAfter?: string;
};

export type ProfileItem = {
  PK: string;
  SK: string;
  quotaBytes: number;
  usedBytes: number;
  reservedBytes: number;
};

export type Page<T> = { items: T[]; nextCursor: string | null };

const table = () => tableName();
const itemKey = (userId: string, id: string) => ({ PK: keys.userPk(userId), SK: keys.nodeSk(id) });
const isConditionFailed = (error: unknown) =>
  (error as { name?: string }).name === "ConditionalCheckFailedException";

export const nodeItem = (userId: string, node: NodeItem) => ({
  ...node,
  PK: keys.userPk(userId),
  SK: keys.nodeSk(node.id),
});

/** Bỏ các trường nội bộ (PK, storageKey, uploadId...) trước khi trả cho client. */
export const toNode = (item: NodeItem): Node => ({
  id: item.id,
  type: item.type,
  name: item.name,
  parentId: item.parentId,
  status: item.status,
  moving: item.moving,
  sizeBytes: item.sizeBytes,
  mimeType: item.mimeType,
  visibility: item.visibility,
  publicUrl: item.publicUrl ?? null,
  thumbnailUrl: item.thumbnailUrl ?? null,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

/** `?limit=` của các API danh sách: mặc định 50, tối đa 100. */
export function pageLimit(raw: string | undefined): number {
  if (raw === undefined) return 50;
  const limit = Number(raw);
  if (!Number.isInteger(limit) || limit < 1)
    throw new AppError("VALIDATION_ERROR", "limit phải là số nguyên dương");
  return Math.min(limit, 100);
}

const encodeCursor = (key: Record<string, unknown> | undefined) =>
  key ? Buffer.from(JSON.stringify(key)).toString("base64url") : null;

function decodeCursor(cursor: string | undefined): Record<string, unknown> | undefined {
  if (!cursor) return undefined;
  try {
    const key = JSON.parse(Buffer.from(cursor, "base64url").toString()) as unknown;
    if (key && typeof key === "object" && !Array.isArray(key))
      return key as Record<string, unknown>;
  } catch {
    // rơi xuống lỗi bên dưới
  }
  throw new AppError("VALIDATION_ERROR", "cursor không hợp lệ");
}

/** Một trang của GSI1 theo GSI1PK (dùng cho thư mục con, thùng rác, link chia sẻ). */
export async function queryGsi1Page<T>(
  pk: string,
  limit: number,
  cursor?: string,
): Promise<Page<T>> {
  const result = await ddb().send(
    new QueryCommand({
      TableName: table(),
      IndexName: GSI1,
      KeyConditionExpression: "GSI1PK = :pk",
      ExpressionAttributeValues: { ":pk": pk },
      Limit: limit,
      ExclusiveStartKey: decodeCursor(cursor),
    }),
  );
  return {
    items: (result.Items ?? []) as T[],
    nextCursor: encodeCursor(result.LastEvaluatedKey),
  };
}

export async function getNode(userId: string, id: string): Promise<NodeItem | null> {
  const result = await ddb().send(new GetCommand({ TableName: table(), Key: itemKey(userId, id) }));
  return (result.Item as NodeItem | undefined) ?? null;
}

export function listChildren(
  userId: string,
  parentId: string | null,
  limit: number,
  cursor?: string,
): Promise<Page<NodeItem>> {
  return queryGsi1Page<NodeItem>(keys.childrenGsi1Pk(userId, parentId), limit, cursor);
}

export function listTrash(userId: string, limit: number, cursor?: string): Promise<Page<NodeItem>> {
  return queryGsi1Page<NodeItem>(keys.trashGsi1Pk(userId), limit, cursor);
}

/** Con trực tiếp có cùng loại và tên (so theo nameKey), không giới hạn 100 mục đầu. */
export async function findChildByName(
  userId: string,
  parentId: string | null,
  type: NodeType,
  name: string,
): Promise<NodeItem | null> {
  const prefix = keys.childrenGsi1Sk(type, name, "");
  let startKey: Record<string, unknown> | undefined;
  do {
    const result = await ddb().send(
      new QueryCommand({
        TableName: table(),
        IndexName: GSI1,
        KeyConditionExpression: "GSI1PK = :pk AND begins_with(GSI1SK, :prefix)",
        ExpressionAttributeValues: {
          ":pk": keys.childrenGsi1Pk(userId, parentId),
          ":prefix": prefix,
        },
        ExclusiveStartKey: startKey,
      }),
    );
    const found = ((result.Items ?? []) as NodeItem[]).find(
      (item) => item.status === "ready" && nameKey(item.name) === nameKey(name),
    );
    if (found) return found;
    startKey = result.LastEvaluatedKey;
  } while (startKey);
  return null;
}

/** parentId phải là thư mục đang hoạt động của người dùng (null = gốc). */
export async function assertFolder(userId: string, parentId: string | null): Promise<void> {
  if (!parentId) return;
  const parent = await getNode(userId, parentId);
  if (!parent || parent.type !== "folder" || parent.status !== "ready")
    throw new AppError("NOT_FOUND", "Thư mục cha không tồn tại");
}

/** Node và mọi thư mục tổ tiên đều chưa vào thùng rác. */
export async function isReachable(userId: string, item: NodeItem): Promise<boolean> {
  if (item.status !== "ready") return false;
  let parentId = item.parentId;
  for (let depth = 0; parentId && depth < 100; depth += 1) {
    const parent = await getNode(userId, parentId);
    if (!parent || parent.status !== "ready") return false;
    parentId = parent.parentId;
  }
  return true;
}

export async function putNode(userId: string, node: NodeItem): Promise<void> {
  await ddb().send(
    new PutCommand({
      TableName: table(),
      Item: nodeItem(userId, node),
      ConditionExpression: "attribute_not_exists(PK)",
    }),
  );
}

/**
 * Cập nhật các trường của node (undefined = xoá trường). `expectStatus`: chỉ ghi khi node đang ở trạng thái đó,
 * sai thì ném ConditionalCheckFailedException — dùng để chuyển trạng thái chỉ một lần khi có request đồng thời.
 */
export async function updateNode(
  userId: string,
  id: string,
  updates: Partial<NodeItem>,
  opts: { expectStatus?: NodeItem["status"] } = {},
): Promise<NodeItem> {
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  const setClauses: string[] = [];
  const removeClauses: string[] = [];
  Object.entries(updates).forEach(([field, value], index) => {
    const name = `#f${index}`;
    names[name] = field;
    if (value === undefined) {
      removeClauses.push(name);
      return;
    }
    const val = `:v${index}`;
    values[val] = value;
    setClauses.push(`${name} = ${val}`);
  });
  const expressions = [
    setClauses.length ? `SET ${setClauses.join(", ")}` : "",
    removeClauses.length ? `REMOVE ${removeClauses.join(", ")}` : "",
  ].filter(Boolean);
  const result = await ddb().send(
    new UpdateCommand({
      TableName: table(),
      Key: itemKey(userId, id),
      UpdateExpression: expressions.join(" "),
      ExpressionAttributeNames: opts.expectStatus ? { ...names, "#expectStatus": "status" } : names,
      // DynamoDB từ chối ExpressionAttributeValues rỗng (khi chỉ có REMOVE)
      ExpressionAttributeValues:
        setClauses.length || opts.expectStatus
          ? { ...values, ...(opts.expectStatus ? { ":expectStatus": opts.expectStatus } : {}) }
          : undefined,
      ReturnValues: "ALL_NEW",
      ConditionExpression: opts.expectStatus
        ? "attribute_exists(PK) AND #expectStatus = :expectStatus"
        : "attribute_exists(PK)",
    }),
  );
  return result.Attributes as NodeItem;
}

export async function deleteNode(userId: string, id: string): Promise<void> {
  await ddb().send(new DeleteCommand({ TableName: table(), Key: itemKey(userId, id) }));
}

const profileKey = (userId: string) => ({ PK: keys.userPk(userId), SK: keys.profileSk() });
type Counters = Pick<ProfileItem, "usedBytes" | "reservedBytes">;

async function readProfile(
  userId: string,
  consistent = false,
): Promise<{ stored?: Partial<ProfileItem>; p: ProfileItem }> {
  const result = await ddb().send(
    new GetCommand({ TableName: table(), Key: profileKey(userId), ConsistentRead: consistent }),
  );
  const stored = result.Item as Partial<ProfileItem> | undefined;
  return {
    stored,
    p: {
      ...profileKey(userId),
      quotaBytes: stored?.quotaBytes ?? DEFAULT_QUOTA_BYTES,
      usedBytes: stored?.usedBytes ?? 0,
      reservedBytes: stored?.reservedBytes ?? 0,
    },
  };
}

export async function profile(userId: string): Promise<ProfileItem> {
  return (await readProfile(userId)).p;
}

/**
 * Đổi bộ đếm dung lượng theo kiểu optimistic: đọc → tính → ghi kèm điều kiện "chưa ai đổi".
 * ConditionExpression của DynamoDB không cho phép phép tính (+, -), nên không thể
 * kiểm tra "used + reserved + size <= quota" ngay trong lệnh ghi.
 *
 * Mọi thao tác tải lên, hoàn tất, xoá của một tài khoản cùng ghi vào một bản ghi hồ sơ, nên khi có
 * nhiều request đồng thời (vd. SDK tải song song nhiều tệp) phải:
 * - đọc nhất quán (ConsistentRead): đọc lại sau khi ghi hụt mà vẫn ra giá trị cũ thì sẽ hụt tiếp;
 * - chờ ngẫu nhiên tăng dần giữa các lần thử để các request không va nhau lần nữa;
 * - hết lượt thì trả 429 RATE_LIMITED (client thử lại được) thay vì 500.
 */
const COUNTER_MAX_ATTEMPTS = 10;
const COUNTER_BACKOFF_BASE_MS = 10;
const COUNTER_BACKOFF_CAP_MS = 400;

const counterBackoff = (attempt: number) =>
  new Promise((resolve) =>
    setTimeout(
      resolve,
      Math.random() * Math.min(COUNTER_BACKOFF_CAP_MS, COUNTER_BACKOFF_BASE_MS * 2 ** attempt),
    ),
  );

async function updateCounters(userId: string, change: (p: ProfileItem) => Counters): Promise<void> {
  for (let attempt = 0; attempt < COUNTER_MAX_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await counterBackoff(attempt);
    const { stored, p } = await readProfile(userId, true);
    const next = change(p);
    const values: Record<string, unknown> = {
      ":q": p.quotaBytes,
      ":u": Math.max(0, next.usedBytes),
      ":r": Math.max(0, next.reservedBytes),
    };
    const unchanged = (["usedBytes", "reservedBytes"] as const).map((field) => {
      if (stored?.[field] === undefined) return `attribute_not_exists(${field})`;
      values[`:old_${field}`] = stored[field];
      return `${field} = :old_${field}`;
    });
    try {
      await ddb().send(
        new UpdateCommand({
          TableName: table(),
          Key: profileKey(userId),
          UpdateExpression:
            "SET quotaBytes = if_not_exists(quotaBytes, :q), usedBytes = :u, reservedBytes = :r",
          ConditionExpression: unchanged.join(" AND "),
          ExpressionAttributeValues: values,
        }),
      );
      return;
    } catch (error) {
      if (!isConditionFailed(error)) throw error;
      // có request khác vừa đổi hồ sơ: đọc lại và thử lại
    }
  }
  throw new AppError(
    "RATE_LIMITED",
    "Có quá nhiều thao tác đồng thời trên tài khoản, vui lòng thử lại sau giây lát",
  );
}

export function reserveQuota(userId: string, size: number): Promise<void> {
  return updateCounters(userId, (p) => {
    if (p.usedBytes + p.reservedBytes + size > p.quotaBytes)
      throw new AppError("STORAGE_QUOTA_EXCEEDED", "Vượt quá dung lượng lưu trữ");
    return { usedBytes: p.usedBytes, reservedBytes: p.reservedBytes + size };
  });
}

export async function releaseReservation(userId: string, size: number): Promise<void> {
  if (size <= 0) return;
  await updateCounters(userId, (p) => ({
    usedBytes: p.usedBytes,
    reservedBytes: p.reservedBytes - size,
  }));
}

export function commitReservation(userId: string, reserved: number, actual: number): Promise<void> {
  return updateCounters(userId, (p) => ({
    usedBytes: p.usedBytes + actual,
    reservedBytes: p.reservedBytes - reserved,
  }));
}

export async function decrementUsed(userId: string, size: number): Promise<void> {
  if (size <= 0) return;
  await updateCounters(userId, (p) => ({
    usedBytes: p.usedBytes - size,
    reservedBytes: p.reservedBytes,
  }));
}

/** Mọi việc của job dọn rác có GSI2SK <= before (đọc hết các trang). */
export async function queryJobs(indexPk: string, before: string): Promise<NodeItem[]> {
  const items: NodeItem[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const result = await ddb().send(
      new QueryCommand({
        TableName: table(),
        IndexName: GSI2,
        KeyConditionExpression: "GSI2PK = :pk AND GSI2SK <= :before",
        ExpressionAttributeValues: { ":pk": indexPk, ":before": before },
        ExclusiveStartKey: startKey,
      }),
    );
    items.push(...((result.Items ?? []) as NodeItem[]));
    startKey = result.LastEvaluatedKey;
  } while (startKey);
  return items;
}

export { GSI2 };
