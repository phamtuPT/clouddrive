import { describe, expect, it } from "vitest";
import { CloudDriveError } from "../src/errors";
import { createHttp } from "../src/http";

const fakeFetch = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("createHttp", () => {
  it("trả data khi success = true", async () => {
    const http = createHttp({
      baseUrl: "https://api/",
      headers: {},
      fetch: fakeFetch(200, { success: true, data: 42 }),
    });
    await expect(http("GET", "/me/usage")).resolves.toBe(42);
  });

  it("ném CloudDriveError với mã lỗi của API", async () => {
    const http = createHttp({
      baseUrl: "https://api",
      headers: {},
      fetch: fakeFetch(429, {
        success: false,
        error: { code: "RATE_LIMITED", message: "Chậm lại", requestId: "r1" },
      }),
    });
    const err = await http("GET", "/nodes").catch((e) => e);
    expect(err).toBeInstanceOf(CloudDriveError);
    expect(err).toMatchObject({ code: "RATE_LIMITED", status: 429, requestId: "r1" });
  });
});
