import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import type { Node } from "@clouddrive/contracts";
import { ddb, tableName } from "../ddb";
import { AppError } from "../errors";
import { keys, GSI1, GSI2 } from "../keys";

export type NodeItem = Node & {
  PK?: string;
  SK?: string;
  GSI1PK?: string;
  GSI1SK?: string;
  GSI2PK?: string;
  GSI2SK?: string;
  storageKey?: string;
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

const table = () => tableName();
const itemKey = (userId: string, id: string) => ({ PK: keys.userPk(userId), SK: keys.nodeSk(id) });

export const nodeItem = (userId: string, node: NodeItem) => ({
  ...node,
  PK: keys.userPk(userId),
  SK: keys.nodeSk(node.id),
});

export async function getNode(userId: string, id: string): Promise<NodeItem | null> {
  const result = await ddb().send(new GetCommand({ TableName: table(), Key: itemKey(userId, id) }));
  return (result.Item as NodeItem | undefined) ?? null;
}

export async function listChildren(
  userId: string,
  parentId: string | null,
  limit: number,
  cursor?: string,
): Promise<{ items: NodeItem[]; nextCursor: string | null }> {
  const result = await ddb().send(
    new QueryCommand({
      TableName: table(),
      IndexName: GSI1,
      KeyConditionExpression: "GSI1PK = :pk",
      ExpressionAttributeValues: { ":pk": keys.childrenGsi1Pk(userId, parentId) },
      Limit: limit,
      ExclusiveStartKey: cursor
        ? JSON.parse(Buffer.from(cursor, "base64url").toString())
        : undefined,
    }),
  );
  const items = (result.Items ?? []) as NodeItem[];
  return {
    items,
    nextCursor: result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString("base64url")
      : null,
  };
}

export async function listTrash(
  userId: string,
  limit: number,
  cursor?: string,
): Promise<{ items: NodeItem[]; nextCursor: string | null }> {
  const result = await ddb().send(
    new QueryCommand({
      TableName: table(),
      IndexName: GSI1,
      KeyConditionExpression: "GSI1PK = :pk",
      ExpressionAttributeValues: { ":pk": keys.trashGsi1Pk(userId) },
      Limit: limit,
      ExclusiveStartKey: cursor
        ? JSON.parse(Buffer.from(cursor, "base64url").toString())
        : undefined,
    }),
  );
  return {
    items: (result.Items ?? []) as NodeItem[],
    nextCursor: result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString("base64url")
      : null,
  };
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

export async function updateNode(
  userId: string,
  id: string,
  updates: Partial<NodeItem>,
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
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: "ALL_NEW",
      ConditionExpression: "attribute_exists(PK)",
    }),
  );
  return result.Attributes as NodeItem;
}

export async function deleteNode(userId: string, id: string): Promise<void> {
  await ddb().send(new DeleteCommand({ TableName: table(), Key: itemKey(userId, id) }));
}

export async function profile(userId: string): Promise<ProfileItem> {
  const result = await ddb().send(
    new GetCommand({ TableName: table(), Key: { PK: keys.userPk(userId), SK: keys.profileSk() } }),
  );
  return (
    (result.Item as ProfileItem | undefined) ?? {
      PK: keys.userPk(userId),
      SK: keys.profileSk(),
      quotaBytes: 5 * 1024 ** 3,
      usedBytes: 0,
      reservedBytes: 0,
    }
  );
}

export async function reserveQuota(userId: string, size: number): Promise<void> {
  const p = await profile(userId);
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table(),
        Key: { PK: p.PK, SK: p.SK },
        UpdateExpression:
          "SET #r = if_not_exists(#r, :zero) + :size, #q = if_not_exists(#q, :quota), #u = if_not_exists(#u, :zero)",
        ConditionExpression:
          "if_not_exists(#u, :zero) + if_not_exists(#r, :zero) + :size <= if_not_exists(#q, :quota)",
        ExpressionAttributeNames: { "#r": "reservedBytes", "#q": "quotaBytes", "#u": "usedBytes" },
        ExpressionAttributeValues: { ":zero": 0, ":size": size, ":quota": 5 * 1024 ** 3 },
      }),
    );
  } catch (error) {
    if ((error as { name?: string }).name === "ConditionalCheckFailedException") {
      throw new AppError("STORAGE_QUOTA_EXCEEDED", "Vượt quá dung lượng lưu trữ");
    }
    throw error;
  }
}

export async function releaseReservation(userId: string, size: number): Promise<void> {
  const p = await profile(userId);
  await ddb().send(
    new UpdateCommand({
      TableName: table(),
      Key: { PK: p.PK, SK: p.SK },
      UpdateExpression: "SET #r = #r - :size",
      ExpressionAttributeNames: { "#r": "reservedBytes" },
      ExpressionAttributeValues: { ":size": size },
    }),
  );
}

export async function commitReservation(
  userId: string,
  reserved: number,
  actual: number,
): Promise<void> {
  const p = await profile(userId);
  await ddb().send(
    new UpdateCommand({
      TableName: table(),
      Key: { PK: p.PK, SK: p.SK },
      UpdateExpression: "SET #r = #r - :reserved, #u = #u + :actual",
      ConditionExpression: "#r >= :reserved AND #u + :actual <= #q",
      ExpressionAttributeNames: { "#r": "reservedBytes", "#u": "usedBytes", "#q": "quotaBytes" },
      ExpressionAttributeValues: { ":reserved": reserved, ":actual": actual },
    }),
  );
}

export async function decrementUsed(userId: string, size: number): Promise<void> {
  const p = await profile(userId);
  await ddb().send(
    new UpdateCommand({
      TableName: table(),
      Key: { PK: p.PK, SK: p.SK },
      UpdateExpression: "SET #u = #u - :size",
      ConditionExpression: "#u >= :size",
      ExpressionAttributeNames: { "#u": "usedBytes" },
      ExpressionAttributeValues: { ":size": size },
    }),
  );
}

export async function queryJobs(indexPk: string, before: string): Promise<NodeItem[]> {
  const result = await ddb().send(
    new QueryCommand({
      TableName: table(),
      IndexName: GSI2,
      KeyConditionExpression: "GSI2PK = :pk AND GSI2SK <= :before",
      ExpressionAttributeValues: { ":pk": indexPk, ":before": before },
    }),
  );
  return (result.Items ?? []) as NodeItem[];
}

export { GSI2 };
