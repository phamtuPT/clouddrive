#!/usr/bin/env node
// Build mọi hàm Lambda của một service: src/functions/<tên>/handler.ts → dist/<tên>/index.mjs
// Chạy từ thư mục service: "build": "node ../../scripts/build-lambda.mjs"
// Terraform (infra/modules/compute) nén dist/<tên>/ thành zip khi deploy.
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";

const cwd = process.cwd();
const functionsDir = join(cwd, "src", "functions");
const distDir = join(cwd, "dist");

if (!existsSync(functionsDir)) {
  console.error(`Không thấy ${functionsDir}`);
  process.exit(1);
}

const names = readdirSync(functionsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(functionsDir, d.name, "handler.ts")))
  .map((d) => d.name);

rmSync(distDir, { recursive: true, force: true });

await Promise.all(
  names.map((name) =>
    build({
      entryPoints: [join(functionsDir, name, "handler.ts")],
      outfile: join(distDir, name, "index.mjs"),
      bundle: true,
      platform: "node",
      target: "node22",
      format: "esm",
      minify: true,
      sourcemap: true,
      logLevel: "warning",
      // sharp nằm trong Lambda layer (services/workers/layers/sharp)
      external: ["sharp"],
      // Cho các thư viện CommonJS còn gọi require() trong bundle ESM
      banner: {
        js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
      },
    }),
  ),
);

console.log(`Đã build ${names.length} hàm: ${names.join(", ")} → ${distDir}`);
