import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

// Luật import một chiều (docs/CloudDrive_DacTa_v2.md, mục 7.3):
//   contracts ← core ← storage ← services/*
//   contracts ← sdk ← apps/web   (sdk và web không dùng contracts/operations — phần đó chỉ chạy trên Node)
const MSG = "Import sai chiều — xem mục 7.3 trong docs/CloudDrive_DacTa_v2.md";
const SERVICES = ["@clouddrive/api", "@clouddrive/platform", "@clouddrive/workers"];
const BACKEND = ["@clouddrive/core", "@clouddrive/storage", ...SERVICES];

const forbid = (names, extra = {}) => ({
  "@typescript-eslint/no-restricted-imports": [
    "error",
    {
      paths: [...names.map((name) => ({ name, message: MSG })), ...(extra.paths ?? [])],
      patterns: names.map((name) => ({ group: [`${name}/*`], message: MSG })),
    },
  ],
});

// contracts/operations đọc openapi.yaml bằng fs → không dùng được trên trình duyệt / trong SDK
const noNodeOnlyContracts = {
  paths: [
    { name: "@clouddrive/contracts/operations", message: "Chỉ dùng trong test và script Node" },
  ],
};

export default defineConfig(
  globalIgnores([
    "**/dist/**",
    "**/node_modules/**",
    "**/coverage/**",
    "**/generated/**",
    "**/playwright-report/**",
    "**/test-results/**",
    "apps/web/public/**",
    "apps/developers/public/**",
    "services/workers/layers/**",
    "tests/load/**",
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["apps/web/src/**", "apps/developers/src/**"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["packages/contracts/**"],
    rules: forbid([...BACKEND, "@clouddrive/web", "clouddrive-sdk"]),
  },
  {
    files: ["packages/core/**"],
    rules: forbid(["@clouddrive/storage", ...SERVICES, "@clouddrive/web", "clouddrive-sdk"]),
  },
  {
    files: ["packages/storage/**"],
    rules: forbid([...SERVICES, "@clouddrive/web", "clouddrive-sdk"]),
  },
  {
    files: ["packages/sdk/src/**"],
    rules: forbid([...BACKEND, "@clouddrive/web"], noNodeOnlyContracts),
  },
  {
    files: ["services/api/**"],
    rules: forbid([
      "@clouddrive/platform",
      "@clouddrive/workers",
      "@clouddrive/web",
      "clouddrive-sdk",
    ]),
  },
  {
    files: ["services/platform/**"],
    rules: forbid(["@clouddrive/api", "@clouddrive/workers", "@clouddrive/web", "clouddrive-sdk"]),
  },
  {
    files: ["services/workers/**"],
    rules: forbid(["@clouddrive/api", "@clouddrive/platform", "@clouddrive/web", "clouddrive-sdk"]),
  },
  {
    files: ["apps/web/src/**", "apps/developers/src/**"],
    rules: forbid(BACKEND, noNodeOnlyContracts),
  },
);
