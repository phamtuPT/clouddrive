// Chạy: API_URL=... pnpm --filter @clouddrive/tests-api test:api
// Thiếu API_URL thì bỏ qua (máy chưa có môi trường dev).
import { describe, expect, it } from "vitest";
import { API_URL, call } from "../env";

describe.skipIf(!API_URL)("smoke", () => {
  it("lỗi của API Gateway dùng vỏ { success: false, error }", async () => {
    const { status, body } = await call("/v1/nodes");
    expect(status).toBe(401);
    expect(body).toMatchObject({ success: false, error: { code: "UNAUTHORIZED" } });
  });

  it("link chia sẻ không tồn tại trả lỗi đúng vỏ", async () => {
    const { body } = await call("/v1/public/shares/khong-ton-tai");
    expect(body.success).toBe(false);
  });
});
