// 7 kịch bản kiểm thử tích hợp (mục 10 của đặc tả) — phải xanh trên prod trước 11/11/2026.
// Đổi test.fixme → test khi kịch bản đã viết xong.
import { test } from "@playwright/test";

test.describe("Mục 10 — 7 kịch bản kiểm thử tích hợp E2E", () => {
  test("1. Đăng ký email, đăng nhập Google cùng email → cùng một Drive", async () => {
    test.fixme();
  });
  test("2. Thư mục lồng nhau, ảnh công khai, mở link R2 ở tab ẩn danh, thumbnail ở chế độ lưới", async () => {
    test.fixme();
  });
  test("3. Tệp riêng tư 300 MB: ngắt mạng ~40% rồi tải tiếp; tải lại trang rồi tải tiếp", async () => {
    test.fixme();
  });
  test("4. Link có mật khẩu, 1 lượt: sai mật khẩu 403, lượt thứ hai 410 SHARE_EXHAUSTED", async () => {
    test.fixme();
  });
  test("5. Công khai → riêng tư: link R2 không mở được, vẫn tải được qua link chia sẻ", async () => {
    test.fixme();
  });
  test("6. Xoá ảnh công khai, khôi phục, job dọn rác với ngày giả lập 31 ngày", async () => {
    test.fixme();
  });
  test("7. Tạo API key, chạy mã SDK mẫu upload + share, vượt 10 rps nhận 429 RATE_LIMITED", async () => {
    test.fixme();
  });
});
