import { spawnSync } from "node:child_process";

const installArgs = process.env.CI
  ? ["exec", "playwright", "install", "--with-deps", "chromium"]
  : ["exec", "playwright", "install", "chromium"];

const installed = spawnSync("pnpm", installArgs, { stdio: "inherit" });
if (installed.status !== 0) {
  process.exit(installed.status ?? 1);
}

const tested = spawnSync("pnpm", ["exec", "playwright", "test"], { stdio: "inherit" });
process.exit(tested.status ?? 1);
