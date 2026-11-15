import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, tableName } from "../ddb";
import { keys } from "../keys";

// Bản ghi APIKEY#{apiKeyId} do fn-developer (Tú) ghi khi tạo khoá.
export type ApiKeyItem = {
  PK: string;
  SK: string;
  /** Người tạo khoá (tài khoản Cognito) */
  userId: string;
  /** Dự án của khoá; khoá cũ (trước khi có dự án) không có, truy cập Drive cá nhân của userId */
  projectId?: string;
  name: string;
  prefix: string;
  createdAt: string;
  revokedAt?: string;
};

export type ApiKeyPrincipal = { dataOwner: string; accountId: string };

const ownerCache = new Map<string, ApiKeyPrincipal>();

/**
 * apiKeyId (từ requestContext.identity.apiKeyId) → chủ dữ liệu mà khoá được thao tác (projectId với khoá
 * của dự án, userId với khoá cũ) và tài khoản tạo khoá. Có cache trong bộ nhớ Lambda.
 */
export async function getApiKeyPrincipal(apiKeyId: string): Promise<ApiKeyPrincipal | null> {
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

  const principal = { dataOwner: item.projectId ?? item.userId, accountId: item.userId };
  ownerCache.set(apiKeyId, principal);
  return principal;
}

/** Chủ dữ liệu của khoá (xem getApiKeyPrincipal). */
export async function getApiKeyOwner(apiKeyId: string): Promise<string | null> {
  return (await getApiKeyPrincipal(apiKeyId))?.dataOwner ?? null;
}
