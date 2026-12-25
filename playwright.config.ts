import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  timeout: 35000,
  use: {
    baseURL: process.env.TEST_URL || "http://127.0.0.1:4236",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: process.env.TEST_URL
    ? undefined
    : {
        command: "npm run dev -- --hostname 127.0.0.1 --port 4236",
        url: "http://127.0.0.1:4236",
        reuseExistingServer: true,
        timeout: 120000,
      },
});
