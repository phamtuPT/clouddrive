import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, tableName } from "../ddb";
import { keys } from "../keys";

// Bản ghi APIKEY#{apiKeyId} do fn-developer (Tú) ghi khi tạo khoá.
export type ApiKeyItem = {
  PK: string;
  SK: string;
  userId: string;
  name: string;
  prefix: string;
  createdAt: string;
  revokedAt?: string;
};

const ownerCache = new Map<string, string>();

/** apiKeyId (từ requestContext.identity.apiKeyId) → userId. Có cache trong bộ nhớ Lambda. */
export async function getApiKeyOwner(apiKeyId: string): Promise<string | null> {
  const cached = ownerCache.get(apiKeyId);
  if (cached) return cached;

  const { Item } = await ddb().send(
    new GetCommand({
      TableName: tableName(),
      Key: { PK: keys.apiKeyPk(apiKeyId), SK: keys.metaSk() },
    }),
  );
  const item = Item as ApiKeyItem | undefined;
  if (!item || item.revokedAt) return null;

  ownerCache.set(apiKeyId, item.userId);
  return item.userId;
}
