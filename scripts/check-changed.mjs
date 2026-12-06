// Runs lint, types and the changed tests for the packages touched since the last commit.
// Fails when files changed but no package was selected (a broken range selects nothing and would pass).
import { execSync, spawnSync } from "node:child_process";

const base = process.argv[2] ?? "HEAD~1";
const changed = execSync(`git diff --name-only ${base}`, {
  encoding: "utf8",
}).trim();
const filter = `--filter=...[${base}]`;
const dry = execSync(
  `pnpm exec turbo run lint check-types test:changed ${filter} --dry=json`,
  {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  },
);
const packages = [
  ...new Set(JSON.parse(dry).tasks.map((t) => t.package)),
].filter((p) => p !== "//");

if (changed && packages.length === 0) {
  console.error(
    `check:changed: files changed since ${base} but no package was selected.`,
  );
  process.exit(1);
}
console.log(
  `check:changed: ${packages.length} package(s) in scope: ${packages.join(", ") || "none"}`,
);
if (!packages.length) process.exit(0);

const run = spawnSync(
  "pnpm",
  ["exec", "turbo", "run", "lint", "check-types", "test:changed", filter],
  {
    stdio: "inherit",
    shell: true,
  },
);
process.exit(run.status ?? 1);
