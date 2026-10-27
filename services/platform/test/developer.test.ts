import {
  APIGatewayClient,
  CreateApiKeyCommand,
  CreateUsagePlanKeyCommand,
  DeleteApiKeyCommand,
  GetUsageCommand,
  GetUsagePlansCommand,
  UpdateApiKeyCommand,
} from "@aws-sdk/client-api-gateway";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { apiEvent } from "@clouddrive/core/testing";
import { mockClient } from "aws-sdk-client-mock";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dateRange,
  generateKeyValue,
  handler,
  resetUsagePlanCache,
} from "../src/functions/developer/handler";

const apigw = mockClient(APIGatewayClient);
const ddb = mockClient(DynamoDBDocumentClient);

const USER = "user-1";

const call = async (opts: Omit<Parameters<typeof apiEvent>[0], "sub">) => {
  const res = await handler(apiEvent({ sub: USER, ...opts }));
  return { status: res.statusCode, body: JSON.parse(res.body) };
};

const stored = (id: string, extra: Record<string, unknown> = {}) => ({
  PK: `APIKEY#${id}`,
  SK: "META",
  GSI1PK: `APIKEYS#${USER}`,
  GSI1SK: "2026-10-20T00:00:00.000Z",
  userId: USER,
  name: `key ${id}`,
  prefix: "cd_live_ab12",
  createdAt: "2026-10-20T00:00:00.000Z",
  ...extra,
});

beforeAll(() => {
  vi.stubEnv("TABLE_NAME", "clouddrive-test");
  vi.stubEnv("USAGE_PLAN_NAME", "clouddrive-test-developer");
});
afterAll(() => vi.unstubAllEnvs());

beforeEach(() => {
  apigw.reset();
  ddb.reset();
  resetUsagePlanCache();
  apigw.on(GetUsagePlansCommand).resolves({
    items: [
      { id: "other", name: "khac" },
      { id: "plan-1", name: "clouddrive-test-developer" },
    ],
  });
});

describe("generateKeyValue", () => {
  it("cd_live_ + 32 ký tự chữ số", () => {
    expect(generateKeyValue()).toMatch(/^cd_live_[A-Za-z0-9]{32}$/);
    expect(generateKeyValue()).not.toBe(generateKeyValue());
  });
});

describe("POST /developer/keys", () => {
  it("tạo khoá, gắn Usage Plan, lưu APIKEY# và trả giá trị khoá một lần", async () => {
    ddb.on(QueryCommand).resolves({ Items: [stored("old", { revokedAt: "2026-10-21" })] });
    apigw.on(CreateApiKeyCommand).resolves({ id: "k1" });
    apigw.on(CreateUsagePlanKeyCommand).resolves({});
    ddb.on(PutCommand).resolves({});

    const { status, body } = await call({
      method: "POST",
      resource: "/v1/developer/keys",
      body: { name: "  Shop của tôi " },
    });

    expect(status).toBe(201);
    const value = apigw.commandCalls(CreateApiKeyCommand)[0]!.args[0].input.value!;
    expect(value).toMatch(/^cd_live_/);
    expect(body.data).toMatchObject({
      id: "k1",
      name: "Shop của tôi",
      key: value,
      prefix: value.slice(0, 12),
      revokedAt: null,
    });
    expect(apigw.commandCalls(CreateUsagePlanKeyCommand)[0]!.args[0].input).toEqual({
      usagePlanId: "plan-1",
      keyId: "k1",
      keyType: "API_KEY",
    });
    const item = ddb.commandCalls(PutCommand)[0]!.args[0].input.Item!;
    expect(item).toMatchObject({
      PK: "APIKEY#k1",
      SK: "META",
      GSI1PK: `APIKEYS#${USER}`,
      userId: USER,
    });
    expect(item).not.toHaveProperty("key");
    expect(JSON.stringify(item)).not.toContain(value);
  });

  it("từ chối khi đã có 5 khoá đang hoạt động", async () => {
    ddb.on(QueryCommand).resolves({ Items: ["a", "b", "c", "d", "e"].map((id) => stored(id)) });

    const { status, body } = await call({
      method: "POST",
      resource: "/v1/developer/keys",
      body: { name: "thứ sáu" },
    });

    expect(status).toBe(409);
    expect(body.error.code).toBe("API_KEY_LIMIT");
    expect(apigw.commandCalls(CreateApiKeyCommand)).toHaveLength(0);
  });

  it("tên rỗng → 400", async () => {
    const { status, body } = await call({
      method: "POST",
      resource: "/v1/developer/keys",
      body: { name: "   " },
    });
    expect(status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("gắn Usage Plan lỗi thì xoá khoá vừa tạo", async () => {
    ddb.on(QueryCommand).resolves({ Items: [] });
    apigw.on(CreateApiKeyCommand).resolves({ id: "k1" });
    apigw.on(CreateUsagePlanKeyCommand).rejects(new Error("boom"));
    apigw.on(DeleteApiKeyCommand).resolves({});

    const { status } = await call({
      method: "POST",
      resource: "/v1/developer/keys",
      body: { name: "x" },
    });

    expect(status).toBe(500);
    expect(apigw.commandCalls(DeleteApiKeyCommand)[0]!.args[0].input).toEqual({ apiKey: "k1" });
    expect(ddb.commandCalls(PutCommand)).toHaveLength(0);
  });
});

describe("GET /developer/keys", () => {
  it("liệt kê khoá của người gọi, không có giá trị khoá", async () => {
    ddb
      .on(QueryCommand)
      .resolves({ Items: [stored("k2"), stored("k1", { revokedAt: "2026-10-22T00:00:00.000Z" })] });

    const { status, body } = await call({ method: "GET", resource: "/v1/developer/keys" });

    expect(status).toBe(200);
    expect(body.data.items).toEqual([
      {
        id: "k2",
        name: "key k2",
        prefix: "cd_live_ab12",
        createdAt: "2026-10-20T00:00:00.000Z",
        revokedAt: null,
      },
      {
        id: "k1",
        name: "key k1",
        prefix: "cd_live_ab12",
        createdAt: "2026-10-20T00:00:00.000Z",
        revokedAt: "2026-10-22T00:00:00.000Z",
      },
    ]);
    const query = ddb.commandCalls(QueryCommand)[0]!.args[0].input;
    expect(query.ExpressionAttributeValues).toEqual({ ":pk": `APIKEYS#${USER}` });
  });
});

describe("DELETE /developer/keys/{id}", () => {
  const del = (id: string) =>
    call({ method: "DELETE", resource: "/v1/developer/keys/{id}", pathParameters: { id } });

  it("vô hiệu hoá trên API Gateway và ghi revokedAt", async () => {
    ddb.on(GetCommand).resolves({ Item: stored("k1") });
    apigw.on(UpdateApiKeyCommand).resolves({});
    ddb
      .on(UpdateCommand)
      .resolves({ Attributes: stored("k1", { revokedAt: "2026-10-27T00:00:00.000Z" }) });

    const { status, body } = await del("k1");

    expect(status).toBe(200);
    expect(body.data).toMatchObject({ id: "k1", revokedAt: "2026-10-27T00:00:00.000Z" });
    expect(apigw.commandCalls(UpdateApiKeyCommand)[0]!.args[0].input).toEqual({
      apiKey: "k1",
      patchOperations: [{ op: "replace", path: "/enabled", value: "false" }],
    });
    expect(apigw.commandCalls(DeleteApiKeyCommand)).toHaveLength(0);
  });

  it("khoá của người khác → 404", async () => {
    ddb.on(GetCommand).resolves({ Item: stored("k1", { userId: "someone-else" }) });
    const { status, body } = await del("k1");
    expect(status).toBe(404);
    expect(body.error.code).toBe("NOT_FOUND");
    expect(apigw.commandCalls(UpdateApiKeyCommand)).toHaveLength(0);
  });

  it("thu hồi lại khoá đã thu hồi thì không gọi API Gateway", async () => {
    ddb.on(GetCommand).resolves({ Item: stored("k1", { revokedAt: "2026-10-22T00:00:00.000Z" }) });
    const { status, body } = await del("k1");
    expect(status).toBe(200);
    expect(body.data.revokedAt).toBe("2026-10-22T00:00:00.000Z");
    expect(apigw.commandCalls(UpdateApiKeyCommand)).toHaveLength(0);
  });
});

describe("GET /developer/usage", () => {
  it("dateRange trả các ngày UTC liên tiếp, kết thúc hôm nay", () => {
    expect(dateRange(3, new Date("2026-03-01T23:30:00Z"))).toEqual([
      "2026-02-27",
      "2026-02-28",
      "2026-03-01",
    ]);
  });

  it("cộng lượt gọi theo ngày của mọi khoá (kể cả đã thu hồi)", async () => {
    ddb.on(QueryCommand).resolves({
      Items: [stored("k1"), stored("k2", { revokedAt: "2026-10-22T00:00:00.000Z" })],
    });
    apigw
      .on(GetUsageCommand, { keyId: "k1" })
      .resolves({
        items: {
          k1: [
            [5, 100],
            [0, 100],
            [2, 98],
          ],
        },
      })
      .on(GetUsageCommand, { keyId: "k2" })
      .resolves({ items: { k2: [[1, 100]] } });

    const { status, body } = await call({
      method: "GET",
      resource: "/v1/developer/usage",
      query: { days: "3" },
    });

    expect(status).toBe(200);
    expect(body.data.items.map((p: { count: number }) => p.count)).toEqual([6, 0, 2]);
    expect(body.data.items).toHaveLength(3);
    const input = apigw.commandCalls(GetUsageCommand)[0]!.args[0].input;
    expect(input.usagePlanId).toBe("plan-1");
    expect(input.startDate).toBe(body.data.items[0].date);
    expect(input.endDate).toBe(body.data.items[2].date);
  });

  it("chưa có khoá nào thì trả 30 ngày toàn 0, không gọi API Gateway", async () => {
    ddb.on(QueryCommand).resolves({ Items: [] });
    const { body } = await call({ method: "GET", resource: "/v1/developer/usage" });
    expect(body.data.items).toHaveLength(30);
    expect(body.data.items.every((p: { count: number }) => p.count === 0)).toBe(true);
    expect(apigw.commandCalls(GetUsageCommand)).toHaveLength(0);
  });

  it("days ngoài 1–90 → 400", async () => {
    const { status } = await call({
      method: "GET",
      resource: "/v1/developer/usage",
      query: { days: "365" },
    });
    expect(status).toBe(400);
  });
});
