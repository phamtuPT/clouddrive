import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { msw } from "msw/vite";
import { defineConfig } from "vite";

export default defineConfig({
  // msw(): phục vụ service worker giả lập API khi chạy dev với VITE_USE_MOCK=true
  plugins: [react(), tailwindcss(), msw()],
  server: { port: 5173 },
});
