import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { msw } from "msw/vite";
import { defineConfig } from "vite";
import { extApiSpec } from "./extApiSpec";

export default defineConfig({
  // msw(): phục vụ service worker giả lập API khi chạy dev với VITE_USE_MOCK=true
  // extApiSpec(): module virtual:ext-api cho trang tài liệu Developer API, sinh từ openapi.yaml
  plugins: [react(), tailwindcss(), msw(), extApiSpec()],
  resolve: {
    alias: {
      "clouddrive-sdk/upload": path.resolve(
        import.meta.dirname,
        "../../packages/sdk/src/upload/index.ts",
      ),
      "clouddrive-sdk": path.resolve(import.meta.dirname, "../../packages/sdk/src/index.ts"),
    },
  },
  server: { port: 5173 },
});
