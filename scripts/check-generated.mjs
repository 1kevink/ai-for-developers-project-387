import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { spawnSync } from "node:child_process";

const roots = ["packages/contract/openapi.yaml", "packages/sdk/src"];

function walk(target, files = []) {
  const stats = statSync(target, { throwIfNoEntry: false });
  if (!stats) {
    return files;
  }
  if (stats.isFile()) {
    files.push(target);
    return files;
  }
  for (const name of readdirSync(target).sort()) {
    walk(join(target, name), files);
  }
  return files;
}

function snapshot() {
  const hash = createHash("sha256");
  for (const root of roots) {
    for (const file of walk(root)) {
      hash.update(relative(".", file));
      hash.update("\0");
      hash.update(readFileSync(file));
      hash.update("\0");
    }
  }
  return hash.digest("hex");
}

const before = snapshot();
const generated = spawnSync("pnpm", ["generate"], { stdio: "inherit" });
if (generated.status !== 0) {
  process.exit(generated.status ?? 1);
}

if (before !== snapshot()) {
  console.error(
    "Generated OpenAPI or SDK files changed. Run `mise run generate` and keep the committed files in sync.",
  );
  process.exit(1);
}
