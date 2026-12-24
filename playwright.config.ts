import { defineConfig, devices } from "@playwright/test";

const apiPort = 3017;
const webPort = 5177;
const apiOrigin = `http://127.0.0.1:${apiPort}`;
const webOrigin = `http://127.0.0.1:${webPort}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: webOrigin,
    trace: process.env.CI ? "on" : "on-first-retry",
    screenshot: process.env.CI ? "on" : "off",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      name: "api",
      command: "pnpm --filter @call-calendar/api exec tsx src/index.ts",
      url: `${apiOrigin}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        PORT: String(apiPort),
      },
    },
    {
      name: "web",
      command: "pnpm --filter @call-calendar/web dev",
      url: webOrigin,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        API_ORIGIN: apiOrigin,
        WEB_PORT: String(webPort),
      },
    },
  ],
});
