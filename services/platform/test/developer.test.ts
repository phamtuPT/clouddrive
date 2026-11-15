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
  generateProjectId,
  handler,
  resetUsagePlanCache,
} from "../src/functions/developer/handler";

const apigw = mockClient(APIGatewayClient);
const ddb = mockClient(DynamoDBDocumentClient);

const USER = "user-1";
const PROJECT = "prj_shop0000demo0001";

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

const project = (id = PROJECT, extra: Record<string, unknown> = {}) => ({
  PK: `PROJECT#${id}`,
  SK: "META",
  GSI1PK: `PROJECTS#${USER}`,
  GSI1SK: "2026-10-19T00:00:00.000Z",
  ownerUserId: USER,
  name: `dự án ${id}`,
  createdAt: "2026-10-19T00:00:00.000Z",
  ...extra,
});

/** Bản ghi META của dự án và hồ sơ dung lượng của kho dự án */
const mockProject = (item = project(), usage = { usedBytes: 0, reservedBytes: 0 }) => {
  const id = item.PK.slice("PROJECT#".length);
  ddb.on(GetCommand, { Key: { PK: `PROJECT#${id}`, SK: "META" } }).resolves({ Item: item });
  ddb
    .on(GetCommand, { Key: { PK: `USER#${id}`, SK: "PROFILE" } })
    .resolves({ Item: { quotaBytes: 1073741824, ...usage } });
};

const keysQuery = { ExpressionAttributeValues: { ":pk": `APIKEYS#${USER}` } };
const projectsQuery = { ExpressionAttributeValues: { ":pk": `PROJECTS#${USER}` } };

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
  it("tạo khoá cho dự án, gắn Usage Plan, lưu APIKEY# và trả giá trị khoá một lần", async () => {
    mockProject();
    ddb.on(QueryCommand).resolves({ Items: [stored("old", { revokedAt: "2026-10-21" })] });
    apigw.on(CreateApiKeyCommand).resolves({ id: "k1" });
    apigw.on(CreateUsagePlanKeyCommand).resolves({});
    ddb.on(PutCommand).resolves({});

    const { status, body } = await call({
      method: "POST",
      resource: "/v1/developer/keys",
      body: { name: "  Shop của tôi ", projectId: PROJECT },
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
      projectId: PROJECT,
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
      projectId: PROJECT,
    });
    expect(item).not.toHaveProperty("key");
    expect(JSON.stringify(item)).not.toContain(value);
  });

  it("từ chối khi dự án đã có 5 khoá đang hoạt động", async () => {
    mockProject();
    ddb.on(QueryCommand).resolves({
      Items: ["a", "b", "c", "d", "e"].map((id) => stored(id, { projectId: PROJECT })),
    });

    const { status, body } = await call({
      method: "POST",
      resource: "/v1/developer/keys",
      body: { name: "thứ sáu", projectId: PROJECT },
    });

    expect(status).toBe(409);
    expect(body.error.code).toBe("API_KEY_LIMIT");
    expect(apigw.commandCalls(CreateApiKeyCommand)).toHaveLength(0);
  });

  it("tên rỗng → 400", async () => {
    const { status, body } = await call({
      method: "POST",
      resource: "/v1/developer/keys",
      body: { name: "   ", projectId: PROJECT },
    });
    expect(status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("khoá của dự án khác đã đủ 5 thì vẫn tạo được cho dự án này", async () => {
    mockProject();
    ddb.on(QueryCommand).resolves({
      Items: ["a", "b", "c", "d", "e"].map((id) => stored(id, { projectId: "prj_other" })),
    });
    apigw.on(CreateApiKeyCommand).resolves({ id: "k6" });
    apigw.on(CreateUsagePlanKeyCommand).resolves({});
    ddb.on(PutCommand).resolves({});

    const { status } = await call({
      method: "POST",
      resource: "/v1/developer/keys",
      body: { name: "x", projectId: PROJECT },
    });
    expect(status).toBe(201);
  });

  it("thiếu projectId → 400; dự án của người khác → 404, không tạo khoá", async () => {
    const missing = await call({
      method: "POST",
      resource: "/v1/developer/keys",
      body: { name: "x" },
    });
    expect(missing.status).toBe(400);

    mockProject(project(PROJECT, { ownerUserId: "someone-else" }));
    const other = await call({
      method: "POST",
      resource: "/v1/developer/keys",
      body: { name: "x", projectId: PROJECT },
    });
    expect(other.status).toBe(404);
    expect(apigw.commandCalls(CreateApiKeyCommand)).toHaveLength(0);
  });

  it("gắn Usage Plan lỗi thì xoá khoá vừa tạo", async () => {
    mockProject();
    ddb.on(QueryCommand).resolves({ Items: [] });
    apigw.on(CreateApiKeyCommand).resolves({ id: "k1" });
    apigw.on(CreateUsagePlanKeyCommand).rejects(new Error("boom"));
    apigw.on(DeleteApiKeyCommand).resolves({});

    const { status } = await call({
      method: "POST",
      resource: "/v1/developer/keys",
      body: { name: "x", projectId: PROJECT },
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
        projectId: null,
      },
      {
        id: "k1",
        name: "key k1",
        prefix: "cd_live_ab12",
        createdAt: "2026-10-20T00:00:00.000Z",
        revokedAt: "2026-10-22T00:00:00.000Z",
        projectId: null,
      },
    ]);
    const query = ddb.commandCalls(QueryCommand)[0]!.args[0].input;
    expect(query.ExpressionAttributeValues).toEqual({ ":pk": `APIKEYS#${USER}` });
  });

  it("lọc theo projectId (khoá cũ không thuộc dự án nào thì không có)", async () => {
    ddb.on(QueryCommand).resolves({
      Items: [
        stored("k3", { projectId: PROJECT }),
        stored("k2", { projectId: "prj_x" }),
        stored("k1"),
      ],
    });
    const { body } = await call({
      method: "GET",
      resource: "/v1/developer/keys",
      query: { projectId: PROJECT },
    });
    expect(body.data.items.map((k: { id: string }) => k.id)).toEqual(["k3"]);
  });
});

describe("dự án", () => {
  it("generateProjectId: prj_ + 16 ký tự [a-z0-9]", () => {
    expect(generateProjectId()).toMatch(/^prj_[a-z0-9]{16}$/);
  });

  it("POST tạo dự án: ghi PROJECT# kèm GSI1 của chủ, trả hạn mức mặc định", async () => {
    ddb.on(QueryCommand, projectsQuery).resolves({ Items: [project("prj_a")] });
    ddb.on(GetCommand).resolves({});
    ddb.on(PutCommand).resolves({});

    const { status, body } = await call({
      method: "POST",
      resource: "/v1/developer/projects",
      body: { name: " Website bán hàng " },
    });

    expect(status).toBe(201);
    expect(body.data).toMatchObject({
      name: "Website bán hàng",
      usedBytes: 0,
      quotaBytes: 1073741824,
      activeKeys: 0,
    });
    expect(body.data.id).toMatch(/^prj_/);
    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input.Item).toMatchObject({
      PK: `PROJECT#${body.data.id}`,
      SK: "META",
      GSI1PK: `PROJECTS#${USER}`,
      ownerUserId: USER,
    });
  });

  it("đủ 5 dự án → 409 PROJECT_LIMIT", async () => {
    ddb.on(QueryCommand, projectsQuery).resolves({
      Items: ["a", "b", "c", "d", "e"].map((id) => project(`prj_${id}`)),
    });
    const { status, body } = await call({
      method: "POST",
      resource: "/v1/developer/projects",
      body: { name: "thứ sáu" },
    });
    expect(status).toBe(409);
    expect(body.error.code).toBe("PROJECT_LIMIT");
    expect(ddb.commandCalls(PutCommand)).toHaveLength(0);
  });

  it("GET liệt kê dự án còn hoạt động kèm dung lượng kho và số khoá đang hoạt động", async () => {
    ddb
      .on(QueryCommand, projectsQuery)
      .resolves({ Items: [project(), project("prj_gone", { deletedAt: "2026-10-30" })] })
      .on(QueryCommand, keysQuery)
      .resolves({
        Items: [
          stored("k1", { projectId: PROJECT }),
          stored("k2", { projectId: PROJECT, revokedAt: "2026-10-22" }),
          stored("k3"),
        ],
      });
    mockProject(project(), { usedBytes: 2048, reservedBytes: 0 });

    const { status, body } = await call({ method: "GET", resource: "/v1/developer/projects" });

    expect(status).toBe(200);
    expect(body.data.items).toEqual([
      {
        id: PROJECT,
        name: `dự án ${PROJECT}`,
        createdAt: "2026-10-19T00:00:00.000Z",
        usedBytes: 2048,
        quotaBytes: 1073741824,
        activeKeys: 1,
      },
    ]);
  });

  it("PATCH đổi tên; dự án của người khác → 404", async () => {
    mockProject();
    ddb.on(QueryCommand).resolves({ Items: [] });
    ddb.on(UpdateCommand).resolves({});
    const ok = await call({
      method: "PATCH",
      resource: "/v1/developer/projects/{id}",
      pathParameters: { id: PROJECT },
      body: { name: "Tên mới" },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.name).toBe("Tên mới");

    ddb.reset();
    mockProject(project(PROJECT, { ownerUserId: "someone-else" }));
    const other = await call({
      method: "PATCH",
      resource: "/v1/developer/projects/{id}",
      pathParameters: { id: PROJECT },
      body: { name: "x" },
    });
    expect(other.status).toBe(404);
    expect(ddb.commandCalls(UpdateCommand)).toHaveLength(0);
  });

  const del = () =>
    call({
      method: "DELETE",
      resource: "/v1/developer/projects/{id}",
      pathParameters: { id: PROJECT },
    });

  it("DELETE dự án còn tệp → 409 PROJECT_NOT_EMPTY, không thu hồi khoá", async () => {
    mockProject(project(), { usedBytes: 0, reservedBytes: 0 });
    ddb
      .on(QueryCommand, { ExpressionAttributeValues: { ":pk": `USER#${PROJECT}` } })
      .resolves({ Items: [{ PK: `USER#${PROJECT}`, SK: "NODE#f1" }] });

    const { status, body } = await del();
    expect(status).toBe(409);
    expect(body.error.code).toBe("PROJECT_NOT_EMPTY");
    expect(apigw.commandCalls(UpdateApiKeyCommand)).toHaveLength(0);
  });

  it("DELETE dự án trống: thu hồi khoá đang hoạt động của dự án, đánh dấu deletedAt", async () => {
    mockProject();
    ddb
      .on(QueryCommand, { ExpressionAttributeValues: { ":pk": `USER#${PROJECT}` } })
      .resolves({ Items: [] })
      .on(QueryCommand, keysQuery)
      .resolves({
        Items: [
          stored("k1", { projectId: PROJECT }),
          stored("k2", { projectId: PROJECT, revokedAt: "2026-10-22" }),
          stored("k3", { projectId: "prj_other" }),
        ],
      });
    apigw.on(UpdateApiKeyCommand).resolves({});
    ddb.on(UpdateCommand).resolves({ Attributes: stored("k1", { revokedAt: "now" }) });

    const { status, body } = await del();

    expect(status).toBe(200);
    expect(body.data).toBeNull();
    expect(apigw.commandCalls(UpdateApiKeyCommand).map((c) => c.args[0].input.apiKey)).toEqual([
      "k1",
    ]);
    const marked = ddb
      .commandCalls(UpdateCommand)
      .map((c) => c.args[0].input)
      .find((i) => i.Key?.PK === `PROJECT#${PROJECT}`)!;
    expect(marked.UpdateExpression).toContain("deletedAt");
    expect(marked.UpdateExpression).toContain("REMOVE GSI1PK");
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

  it("lọc theo projectId chỉ cộng khoá của dự án đó", async () => {
    ddb.on(QueryCommand).resolves({
      Items: [stored("k1", { projectId: PROJECT }), stored("k2", { projectId: "prj_other" })],
    });
    apigw.on(GetUsageCommand).resolves({ items: { k1: [[3, 100]] } });

    const { body } = await call({
      method: "GET",
      resource: "/v1/developer/usage",
      query: { days: "1", projectId: PROJECT },
    });
    expect(body.data.items[0].count).toBe(3);
    expect(apigw.commandCalls(GetUsageCommand).map((c) => c.args[0].input.keyId)).toEqual(["k1"]);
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
