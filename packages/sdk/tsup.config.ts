import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", upload: "src/upload/index.ts" },
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  sourcemap: true,
  target: "es2022",
  // SDK phát hành npm không được phụ thuộc package nội bộ lúc chạy
  noExternal: ["@clouddrive/contracts"],
});
