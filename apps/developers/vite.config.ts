import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { extApiSpec } from "./extApiSpec";

// Cổng thông tin cho lập trình viên (developers.clouddrive.io.vn): trang tĩnh, không đăng nhập.
// Dùng chung giao diện (index.css, Icon, CodeWindow) với apps/web qua alias @web.
export default defineConfig({
  // extApiSpec(): module virtual:ext-api sinh từ openapi.yaml cho trang Tra cứu API
  plugins: [react(), tailwindcss(), extApiSpec()],
  resolve: {
    alias: { "@web": path.resolve(import.meta.dirname, "../web/src") },
  },
  server: { port: 5175 },
});
