// fn-developer (M7) — Tú, T14a. Route khớp với các operation có x-cd-module: developer trong openapi.yaml.
// Dự án: PROJECT#{prj_…} / META; kho tệp của dự án nằm dưới USER#{prj_…} (xem core/repos/projects.ts),
//   tối đa 5 dự án mỗi người; chỉ xoá được dự án đã trống, khi xoá thì thu hồi mọi khoá của dự án.
// Tạo khoá: CreateApiKey (giá trị cd_live_… tự sinh) + CreateUsagePlanKey + ghi APIKEY#{id} kèm projectId;
//   tối đa 5 khoá đang hoạt động mỗi dự án.
// Thu hồi: UpdateApiKey enabled=false + ghi revokedAt (không xoá, để còn thống kê).
// Thống kê: GetUsage của Usage Plan, cộng theo ngày cho mọi khoá của người dùng (hoặc của một dự án).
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
  MAX_PROJECTS,
  PROJECT_ID_PREFIX,
  type ApiKey,
  type CreatedApiKey,
  type Project,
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
  profile,
  reply,
  tableName,
  type ApiKeyItem,
  type ProjectItem,
  type RequestContext,
} from "@clouddrive/core";
import { z } from "zod";

const apigw = new APIGatewayClient({});

const KEY_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const KEY_RANDOM_LENGTH = 32;
/** prefix = "cd_live_" + 4 ký tự đầu của phần ngẫu nhiên, ví dụ cd_live_ab12. */
const PREFIX_LENGTH = API_KEY_PREFIX.length + 4;

const nameSchema = z.object({ name: z.string().trim().min(1).max(64) });
const createKeySchema = nameSchema.extend({ projectId: z.string().min(1) });
const listKeysSchema = z.object({ projectId: z.string().min(1).optional() });
const usageSchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(30),
  projectId: z.string().min(1).optional(),
});

type StoredApiKey = ApiKeyItem & { GSI1PK: string; GSI1SK: string };
type StoredProject = ProjectItem & { GSI1PK?: string; GSI1SK?: string };

const PROJECT_ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
/** prj_ + 16 ký tự [a-z0-9] ngẫu nhiên. */
export function generateProjectId(): string {
  let random = "";
  for (let i = 0; i < 16; i++) random += PROJECT_ID_ALPHABET[randomInt(PROJECT_ID_ALPHABET.length)];
  return PROJECT_ID_PREFIX + random;
}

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

/** Tài khoản đăng nhập (dự án và khoá API thuộc về con người, không thuộc kho dữ liệu). */
function userId(ctx: RequestContext): string {
  if (!ctx.caller) throw new AppError("UNAUTHORIZED");
  return ctx.caller.accountId;
}

function toApiKey(item: ApiKeyItem & { PK: string }): ApiKey {
  return {
    id: item.PK.slice(keys.apiKeyPk("").length),
    name: item.name,
    prefix: item.prefix,
    createdAt: item.createdAt,
    revokedAt: item.revokedAt ?? null,
    projectId: item.projectId ?? null,
  };
}

const projectIdOf = (item: ProjectItem) => item.PK.slice(keys.projectPk("").length);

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

// ------------------------------------------------------------------ dự án

/** Dự án còn hoạt động của người dùng, cũ nhất trước. */
async function listUserProjects(owner: string): Promise<StoredProject[]> {
  const items: StoredProject[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const page = await ddb().send(
      new QueryCommand({
        TableName: tableName(),
        IndexName: GSI1,
        KeyConditionExpression: "GSI1PK = :pk",
        ExpressionAttributeValues: { ":pk": keys.projectsGsi1Pk(owner) },
        ExclusiveStartKey,
      }),
    );
    items.push(...((page.Items ?? []) as StoredProject[]));
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items.filter((p) => !p.deletedAt);
}

/** Dự án của người gọi; không có, đã xoá hoặc của người khác thì 404 (không lộ là có tồn tại). */
async function ownedProject(owner: string, projectId: string): Promise<StoredProject> {
  const { Item } = await ddb().send(
    new GetCommand({
      TableName: tableName(),
      Key: { PK: keys.projectPk(projectId), SK: keys.metaSk() },
    }),
  );
  const item = Item as StoredProject | undefined;
  if (!item || item.deletedAt || item.ownerUserId !== owner)
    throw new AppError("NOT_FOUND", "Không tìm thấy dự án");
  return item;
}

async function toProject(item: ProjectItem, userKeys: StoredApiKey[]): Promise<Project> {
  const id = projectIdOf(item);
  const usage = await profile(id);
  return {
    id,
    name: item.name,
    createdAt: item.createdAt,
    usedBytes: usage.usedBytes,
    quotaBytes: usage.quotaBytes,
    activeKeys: userKeys.filter((k) => k.projectId === id && !k.revokedAt).length,
  };
}

async function listProjects(ctx: RequestContext) {
  const owner = userId(ctx);
  const [projects, userKeys] = await Promise.all([listUserProjects(owner), listUserKeys(owner)]);
  return { items: await Promise.all(projects.map((p) => toProject(p, userKeys))) };
}

async function createProject(ctx: RequestContext) {
  const owner = userId(ctx);
  const { name } = nameSchema.parse(ctx.body);
  if ((await listUserProjects(owner)).length >= MAX_PROJECTS)
    throw new AppError("PROJECT_LIMIT", `Tối đa ${MAX_PROJECTS} dự án mỗi tài khoản.`);

  const id = generateProjectId();
  const createdAt = new Date().toISOString();
  const item: StoredProject = {
    PK: keys.projectPk(id),
    SK: keys.metaSk(),
    GSI1PK: keys.projectsGsi1Pk(owner),
    GSI1SK: createdAt,
    ownerUserId: owner,
    name,
    createdAt,
  };
  await ddb().send(
    new PutCommand({
      TableName: tableName(),
      Item: item,
      ConditionExpression: "attribute_not_exists(PK)",
    }),
  );
  return reply(await toProject(item, []), 201);
}

async function renameProject(ctx: RequestContext) {
  const owner = userId(ctx);
  const item = await ownedProject(owner, ctx.params.id!);
  const { name } = nameSchema.parse(ctx.body);
  await ddb().send(
    new UpdateCommand({
      TableName: tableName(),
      Key: { PK: item.PK, SK: item.SK },
      UpdateExpression: "SET #name = :name",
      ConditionExpression: "attribute_not_exists(deletedAt)",
      ExpressionAttributeNames: { "#name": "name" },
      ExpressionAttributeValues: { ":name": name },
    }),
  );
  return toProject({ ...item, name }, await listUserKeys(owner));
}

async function disableKey(id: string) {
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
  return Attributes as ApiKeyItem;
}

/**
 * Chỉ xoá dự án đã trống (không còn tệp, thư mục, kể cả trong thùng rác), để không bao giờ xoá nhầm dữ liệu
 * của ứng dụng đang chạy. Thu hồi mọi khoá của dự án, đánh dấu deletedAt (giữ bản ghi cho thống kê cũ).
 */
async function deleteProject(ctx: RequestContext) {
  const owner = userId(ctx);
  const item = await ownedProject(owner, ctx.params.id!);
  const id = projectIdOf(item);

  const usage = await profile(id);
  const nodes = await ddb().send(
    new QueryCommand({
      TableName: tableName(),
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :node)",
      ExpressionAttributeValues: { ":pk": keys.userPk(id), ":node": keys.nodeSk("") },
      Limit: 1,
    }),
  );
  if (usage.usedBytes + usage.reservedBytes > 0 || (nodes.Items?.length ?? 0) > 0)
    throw new AppError("PROJECT_NOT_EMPTY", "Dự án vẫn còn tệp");

  const active = (await listUserKeys(owner)).filter((k) => k.projectId === id && !k.revokedAt);
  for (const key of active) await disableKey(toApiKey(key).id);

  await ddb().send(
    new UpdateCommand({
      TableName: tableName(),
      Key: { PK: item.PK, SK: item.SK },
      // Bỏ khỏi GSI1 để không còn trong danh sách dự án
      UpdateExpression: "SET deletedAt = :now REMOVE GSI1PK, GSI1SK",
      ExpressionAttributeValues: { ":now": new Date().toISOString() },
    }),
  );
  return null;
}

// ------------------------------------------------------------------ khoá API

async function createApiKey(ctx: RequestContext) {
  const owner = userId(ctx);
  const { name, projectId } = createKeySchema.parse(ctx.body);
  await ownedProject(owner, projectId);

  const active = (await listUserKeys(owner)).filter(
    (k) => k.projectId === projectId && !k.revokedAt,
  ).length;
  if (active >= MAX_ACTIVE_API_KEYS) {
    throw new AppError(
      "API_KEY_LIMIT",
      `Tối đa ${MAX_ACTIVE_API_KEYS} khoá đang hoạt động mỗi dự án. Hãy thu hồi bớt khoá cũ.`,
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
      projectId,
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
  const { projectId } = listKeysSchema.parse(ctx.query);
  const items = await listUserKeys(userId(ctx));
  return {
    items: items.filter((k) => !projectId || k.projectId === projectId).map(toApiKey),
  };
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
  return toApiKey(await disableKey(id));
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
  const { days, projectId } = usageSchema.parse(ctx.query);
  const dates = dateRange(days);
  const counts = new Array<number>(days).fill(0);

  const userKeys = (await listUserKeys(owner)).filter(
    (k) => !projectId || k.projectId === projectId,
  );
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
  "GET /developer/projects": listProjects,
  "POST /developer/projects": createProject,
  "PATCH /developer/projects/{id}": renameProject,
  "DELETE /developer/projects/{id}": deleteProject,
  "POST /developer/keys": createApiKey,
  "GET /developer/keys": listApiKeys,
  "DELETE /developer/keys/{id}": revokeApiKey,
  "GET /developer/usage": getDeveloperUsage,
});
