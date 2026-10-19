import { defineConfig } from "vitest/config";

export default defineConfig({
  // Tắt log JSON của Powertools khi chạy test (test cố ý tạo message lỗi)
  test: { env: { POWERTOOLS_LOG_LEVEL: "SILENT" } },
});
