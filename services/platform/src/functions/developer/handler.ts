// fn-developer (M7) — Tú, T14a. Route khớp với các operation có x-cd-module: developer trong openapi.yaml.
// Tạo khoá: CreateApiKey (giá trị cd_live_… tự sinh) + CreateUsagePlanKey + ghi APIKEY#{id}; tối đa 5 khoá/người.
// Thu hồi: UpdateApiKey enabled=false + ghi revokedAt (không xoá, để còn thống kê).
// Thống kê: GetUsage của Usage Plan, cộng theo ngày cho mọi khoá của người dùng.
import { randomInt } from "node:crypto";
import {
  APIGatewayClient,
  CreateApiKeyCommand,
  CreateUsagePlanKeyCommand,
  DeleteApiKeyCommand,
  GetUsageCommand,
  GetUsagePlansCommand,
  UpdateApiKeyCommand,
} from "@aws-sdk/client-api-gateway";
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import {
  API_KEY_PREFIX,
  MAX_ACTIVE_API_KEYS,
  type ApiKey,
  type CreatedApiKey,
  type UsagePoint,
} from "@clouddrive/contracts";
import {
  AppError,
  createRouter,
  ddb,
  env,
  GSI1,
  keys,
  logger,
  reply,
  tableName,
  type ApiKeyItem,
  type RequestContext,
} from "@clouddrive/core";
import { z } from "zod";

const apigw = new APIGatewayClient({});

const KEY_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const KEY_RANDOM_LENGTH = 32;
/** prefix = "cd_live_" + 4 ký tự đầu của phần ngẫu nhiên, ví dụ cd_live_ab12. */
const PREFIX_LENGTH = API_KEY_PREFIX.length + 4;

const createSchema = z.object({ name: z.string().trim().min(1).max(64) });
const usageSchema = z.object({ days: z.coerce.number().int().min(1).max(90).default(30) });

type StoredApiKey = ApiKeyItem & { GSI1PK: string; GSI1SK: string };

/** cd_live_ + 32 ký tự [A-Za-z0-9] ngẫu nhiên (mục 4.3). */
export function generateKeyValue(): string {
  let random = "";
  for (let i = 0; i < KEY_RANDOM_LENGTH; i++)
    random += KEY_ALPHABET[randomInt(KEY_ALPHABET.length)];
  return API_KEY_PREFIX + random;
}

let usagePlanId: Promise<string> | undefined;

/** Tra id Usage Plan theo USAGE_PLAN_NAME một lần mỗi container. */
function getUsagePlanId(): Promise<string> {
  usagePlanId ??= (async () => {
    const name = env("USAGE_PLAN_NAME");
    let position: string | undefined;
    do {
      const page = await apigw.send(new GetUsagePlansCommand({ position, limit: 500 }));
      const plan = page.items?.find((p) => p.name === name);
      if (plan?.id) return plan.id;
      position = page.position;
    } while (position);
    throw new Error(`Không tìm thấy Usage Plan ${name}`);
  })().catch((err: unknown) => {
    usagePlanId = undefined;
    throw err;
  });
  return usagePlanId;
}

/** Chỉ dùng trong unit test. */
export function resetUsagePlanCache() {
  usagePlanId = undefined;
}

function userId(ctx: RequestContext): string {
  if (!ctx.caller) throw new AppError("UNAUTHORIZED");
  return ctx.caller.userId;
}

function toApiKey(item: ApiKeyItem & { PK: string }): ApiKey {
  return {
    id: item.PK.slice(keys.apiKeyPk("").length),
    name: item.name,
    prefix: item.prefix,
    createdAt: item.createdAt,
    revokedAt: item.revokedAt ?? null,
  };
}

/** Mọi khoá của người dùng (kể cả đã thu hồi), mới nhất trước. */
async function listUserKeys(owner: string): Promise<StoredApiKey[]> {
  const items: StoredApiKey[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const page = await ddb().send(
      new QueryCommand({
        TableName: tableName(),
        IndexName: GSI1,
        KeyConditionExpression: "GSI1PK = :pk",
        ExpressionAttributeValues: { ":pk": keys.apiKeysGsi1Pk(owner) },
        ScanIndexForward: false,
        ExclusiveStartKey,
      }),
    );
    items.push(...((page.Items ?? []) as StoredApiKey[]));
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

async function createApiKey(ctx: RequestContext) {
  const owner = userId(ctx);
  const { name } = createSchema.parse(ctx.body);

  const active = (await listUserKeys(owner)).filter((k) => !k.revokedAt).length;
  if (active >= MAX_ACTIVE_API_KEYS) {
    throw new AppError(
      "API_KEY_LIMIT",
      `Tối đa ${MAX_ACTIVE_API_KEYS} khoá đang hoạt động. Hãy thu hồi bớt khoá cũ.`,
    );
  }

  const value = generateKeyValue();
  const planId = await getUsagePlanId();
  const created = await apigw.send(
    new CreateApiKeyCommand({
      name: `cd-${owner}-${Date.now()}`,
      description: name,
      enabled: true,
      value,
    }),
  );
  const id = created.id!;

  try {
    await apigw.send(
      new CreateUsagePlanKeyCommand({ usagePlanId: planId, keyId: id, keyType: "API_KEY" }),
    );
    const createdAt = new Date().toISOString();
    const item: StoredApiKey = {
      PK: keys.apiKeyPk(id),
      SK: keys.metaSk(),
      GSI1PK: keys.apiKeysGsi1Pk(owner),
      GSI1SK: createdAt,
      userId: owner,
      name,
      prefix: value.slice(0, PREFIX_LENGTH),
      createdAt,
    };
    await ddb().send(
      new PutCommand({
        TableName: tableName(),
        Item: item,
        ConditionExpression: "attribute_not_exists(PK)",
      }),
    );
    const result: CreatedApiKey = { ...toApiKey(item), key: value };
    return reply(result, 201);
  } catch (err) {
    // Không để lại khoá "mồ côi" trên API Gateway mà không có bản ghi để quản lý.
    await apigw.send(new DeleteApiKeyCommand({ apiKey: id })).catch((cleanupErr: unknown) => {
      logger.error("Không xoá được khoá API dở dang", { apiKeyId: id, error: cleanupErr });
    });
    throw err;
  }
}

async function listApiKeys(ctx: RequestContext) {
  const items = await listUserKeys(userId(ctx));
  return { items: items.map(toApiKey) };
}

async function revokeApiKey(ctx: RequestContext) {
  const owner = userId(ctx);
  const id = ctx.params.id!;
  const { Item } = await ddb().send(
    new GetCommand({ TableName: tableName(), Key: { PK: keys.apiKeyPk(id), SK: keys.metaSk() } }),
  );
  const item = Item as ApiKeyItem | undefined;
  if (!item || item.userId !== owner) throw new AppError("NOT_FOUND", "Không tìm thấy khoá API");
  if (item.revokedAt) return toApiKey(item);

  await apigw.send(
    new UpdateApiKeyCommand({
      apiKey: id,
      patchOperations: [{ op: "replace", path: "/enabled", value: "false" }],
    }),
  );
  const { Attributes } = await ddb().send(
    new UpdateCommand({
      TableName: tableName(),
      Key: { PK: keys.apiKeyPk(id), SK: keys.metaSk() },
      UpdateExpression: "SET revokedAt = if_not_exists(revokedAt, :now)",
      ExpressionAttributeValues: { ":now": new Date().toISOString() },
      ReturnValues: "ALL_NEW",
    }),
  );
  return toApiKey(Attributes as ApiKeyItem);
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** Danh sách `days` ngày (UTC) kết thúc ở hôm nay, cũ nhất trước. */
export function dateRange(days: number, today = new Date()): string[] {
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Array.from({ length: days }, (_, i) =>
    isoDate(new Date(end - (days - 1 - i) * 86_400_000)),
  );
}

async function getDeveloperUsage(ctx: RequestContext) {
  const owner = userId(ctx);
  const { days } = usageSchema.parse(ctx.query);
  const dates = dateRange(days);
  const counts = new Array<number>(days).fill(0);

  const userKeys = await listUserKeys(owner);
  if (userKeys.length > 0) {
    const planId = await getUsagePlanId();
    const pages = await Promise.all(
      userKeys.map((k) =>
        apigw.send(
          new GetUsageCommand({
            usagePlanId: planId,
            keyId: toApiKey(k).id,
            startDate: dates[0],
            endDate: dates[days - 1],
          }),
        ),
      ),
    );
    // items: { keyId: [[đã dùng, còn lại], …] } — mỗi phần tử một ngày, bắt đầu từ startDate
    for (const page of pages) {
      for (const perDay of Object.values(page.items ?? {})) {
        perDay.forEach(([used = 0] = [], i) => {
          if (i < days) counts[i]! += used;
        });
      }
    }
  }

  const items: UsagePoint[] = dates.map((date, i) => ({ date, count: counts[i]! }));
  return { items };
}

export const handler = createRouter({
  "POST /developer/keys": createApiKey,
  "GET /developer/keys": listApiKeys,
  "DELETE /developer/keys/{id}": revokeApiKey,
  "GET /developer/usage": getDeveloperUsage,
});
