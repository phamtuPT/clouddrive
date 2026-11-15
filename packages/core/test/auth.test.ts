// Người gọi theo kênh và theo dự án: kho dữ liệu (userId) và tài khoản đứng sau request (accountId).
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it } from "vitest";
import { resolveCaller } from "../src/auth";
import { AppError } from "../src/errors";
import { resetProjectOwnerCache } from "../src/repos/projects";
import { apiEvent } from "../src/testing";

const ddb = mockClient(DynamoDBDocumentClient);
const PROJECT = "prj_shop0000demo0001";

beforeEach(() => {
  process.env.TABLE_NAME = "test-table";
  ddb.reset();
  resetProjectOwnerCache();
  ddb.on(GetCommand).resolves({}); // không có bản ghi
  ddb.on(GetCommand, { Key: { PK: `PROJECT#${PROJECT}`, SK: "META" } }).resolves({
    Item: { PK: `PROJECT#${PROJECT}`, SK: "META", ownerUserId: "u1", name: "Shop" },
  });
});

const web = (resource: string, headers?: Record<string, string>, sub = "u1") =>
  apiEvent({ method: "GET", resource, sub, headers });

describe("resolveCaller — kênh web", () => {
  it("không có header dự án: thao tác trên Drive cá nhân", async () => {
    expect(await resolveCaller(web("/v1/nodes"), "web")).toEqual({
      userId: "u1",
      accountId: "u1",
      channel: "web",
    });
  });

  it("header dự án của chính mình (không phân biệt hoa thường): thao tác trên kho dự án", async () => {
    const caller = await resolveCaller(
      web("/v1/nodes", { "x-clouddrive-project": PROJECT }),
      "web",
    );
    expect(caller).toEqual({ userId: PROJECT, accountId: "u1", channel: "web" });
  });

  it("dự án của người khác hoặc không tồn tại → 404, không lộ dữ liệu", async () => {
    const other = resolveCaller(web("/v1/nodes", { "X-CloudDrive-Project": PROJECT }, "u2"), "web");
    await expect(other).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    const missing = resolveCaller(web("/v1/nodes", { "X-CloudDrive-Project": "prj_nope" }), "web");
    await expect(missing).rejects.toBeInstanceOf(AppError);
  });

  it("dự án đã xoá → 404", async () => {
    ddb.on(GetCommand, { Key: { PK: `PROJECT#${PROJECT}`, SK: "META" } }).resolves({
      Item: { ownerUserId: "u1", deletedAt: "2026-11-01T00:00:00.000Z" },
    });
    await expect(
      resolveCaller(web("/v1/nodes", { "X-CloudDrive-Project": PROJECT }), "web"),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("operation của tài khoản (developer, hồ sơ) bỏ qua header dự án", async () => {
    for (const resource of ["/v1/developer/keys", "/v1/developer/projects/{id}", "/v1/me"]) {
      const caller = await resolveCaller(web(resource, { "X-CloudDrive-Project": PROJECT }), "web");
      expect(caller?.userId, resource).toBe("u1");
    }
    // /me/usage là dung lượng của kho đang xem nên vẫn theo dự án
    const usage = await resolveCaller(
      web("/v1/me/usage", { "X-CloudDrive-Project": PROJECT }),
      "web",
    );
    expect(usage?.userId).toBe(PROJECT);
  });
});

describe("resolveCaller — kênh ext", () => {
  const ext = (apiKeyId: string) =>
    apiEvent({ method: "GET", resource: "/ext/v1/nodes", apiKeyId });

  it("khoá của dự án → kho dự án; khoá cũ → Drive cá nhân", async () => {
    ddb
      .on(GetCommand, { Key: { PK: "APIKEY#k-project", SK: "META" } })
      .resolves({ Item: { userId: "u1", projectId: PROJECT } })
      .on(GetCommand, { Key: { PK: "APIKEY#k-legacy", SK: "META" } })
      .resolves({ Item: { userId: "u1" } });

    expect(await resolveCaller(ext("k-project"), "ext")).toEqual({
      userId: PROJECT,
      accountId: "u1",
      channel: "ext",
    });
    expect(await resolveCaller(ext("k-legacy"), "ext")).toEqual({
      userId: "u1",
      accountId: "u1",
      channel: "ext",
    });
  });

  it("khoá đã thu hồi → 401", async () => {
    ddb
      .on(GetCommand, { Key: { PK: "APIKEY#k-revoked", SK: "META" } })
      .resolves({ Item: { userId: "u1", revokedAt: "2026-11-01" } });
    await expect(resolveCaller(ext("k-revoked"), "ext")).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});
