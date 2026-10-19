import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AppError, notImplemented } from "../src/errors";
import { createRouter, parseResource, reply } from "../src/router";
import { apiEvent } from "../src/testing";

const resolveCaller = async (_e: unknown, channel: string) =>
  channel === "public" ? null : { userId: "u1", channel: channel as "web" | "ext" };

const router = createRouter(
  {
    "GET /nodes/{id}": async (ctx) => ({
      id: ctx.params.id,
      channel: ctx.channel,
      user: ctx.caller?.userId,
    }),
    "POST /folders": async (ctx) =>
      reply(z.object({ name: z.string().min(1) }).parse(ctx.body), 201),
    "DELETE /trash/{id}": async () => {
      throw new AppError("NODE_BUSY", "Đang chuyển kho");
    },
    "GET /public/shares/{id}": async (ctx) => ({ caller: ctx.caller }),
    "GET /me/usage": async () => notImplemented("getUsage"),
  },
  { resolveCaller },
);

const body = (res: { body: string }) => JSON.parse(res.body);

describe("parseResource", () => {
  it("nhận ra 3 kênh", () => {
    expect(parseResource("/v1/nodes/{id}")).toEqual({ channel: "web", path: "/nodes/{id}" });
    expect(parseResource("/ext/v1/nodes")).toEqual({ channel: "ext", path: "/nodes" });
    expect(parseResource("/v1/public/shares/{id}")).toEqual({
      channel: "public",
      path: "/public/shares/{id}",
    });
  });
});

describe("createRouter", () => {
  it("trả vỏ thành công và dùng chung route cho web/ext", async () => {
    for (const resource of ["/v1/nodes/{id}", "/ext/v1/nodes/{id}"]) {
      const res = await router(apiEvent({ method: "GET", resource, pathParameters: { id: "n1" } }));
      expect(res.statusCode).toBe(200);
      expect(body(res)).toEqual({
        success: true,
        data: { id: "n1", channel: resource.startsWith("/ext") ? "ext" : "web", user: "u1" },
      });
      expect(res.headers?.["Access-Control-Allow-Origin"]).toBeDefined();
    }
  });

  it("reply() đổi mã HTTP", async () => {
    const res = await router(
      apiEvent({ method: "POST", resource: "/v1/folders", body: { name: "a" } }),
    );
    expect(res.statusCode).toBe(201);
  });

  it("ZodError → 400 VALIDATION_ERROR", async () => {
    const res = await router(
      apiEvent({ method: "POST", resource: "/v1/folders", body: { name: "" } }),
    );
    expect(res.statusCode).toBe(400);
    expect(body(res).error.code).toBe("VALIDATION_ERROR");
  });

  it("AppError → đúng mã HTTP theo ERROR_STATUS", async () => {
    const res = await router(apiEvent({ method: "DELETE", resource: "/v1/trash/{id}" }));
    expect(res.statusCode).toBe(409);
    expect(body(res)).toMatchObject({
      success: false,
      error: { code: "NODE_BUSY", requestId: "test-request" },
    });
  });

  it("route chưa làm → 501 NOT_IMPLEMENTED", async () => {
    const res = await router(apiEvent({ method: "GET", resource: "/v1/me/usage" }));
    expect(res.statusCode).toBe(501);
  });

  it("kênh public không có người gọi", async () => {
    const res = await router(apiEvent({ method: "GET", resource: "/v1/public/shares/{id}" }));
    expect(body(res).data).toEqual({ caller: null });
  });
});
