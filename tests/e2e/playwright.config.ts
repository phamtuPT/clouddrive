// Lần đầu: pnpm --filter @clouddrive/tests-e2e exec playwright install chromium
// Chạy:    WEB_URL=https://dxxxx.cloudfront.net pnpm --filter @clouddrive/tests-e2e test:e2e
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./specs",
  timeout: 120_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.WEB_URL ?? "http://localhost:5173",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
