// Runs lint, types and the changed tests for the packages touched since the last commit.
// A commit that touches only files outside apps/ and packages/ (docs, root config, scripts, CI)
// selects no package by design: it gets the format and docs checks instead.
// Fails when a file under apps/ or packages/ changed and no package was selected
// (a broken range selects nothing and would pass).
import { execSync, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const inPackages = (file) => /^(apps|packages)\//.test(file);

/**
 * Decides what a change needs.
 * @param {string} changedOutput raw `git diff --name-only` output (LF or CRLF)
 * @param {string[]} packages the packages turbo selected
 * @returns {{ files: string[], mode: "none" | "packages" | "root" | "error" }}
 */
export function classify(changedOutput, packages) {
  const files = changedOutput
    .split(/\r?\n/)
    .map((f) => f.trim())
    .filter(Boolean);
  const touchesPackages = files.some(inPackages);
  if (touchesPackages && packages.length === 0) return { files, mode: "error" };
  if (packages.length > 0) return { files, mode: "packages" };
  return { files, mode: files.length > 0 ? "root" : "none" };
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: true });
  return r.status ?? 1;
}

function main() {
  const base = process.argv[2] ?? "HEAD~1";
  const changed = execSync(`git diff --name-only ${base}`, {
    encoding: "utf8",
  });
  const filter = `--filter=...[${base}]`;
  const dry = execSync(
    `pnpm exec turbo run lint check-types test:changed ${filter} --dry=json`,
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const packages = [
    ...new Set(JSON.parse(dry).tasks.map((t) => t.package)),
  ].filter((p) => p !== "//");
  const { files, mode } = classify(changed, packages);

  if (mode === "error") {
    console.error(
      `check:changed: files under apps/ or packages/ changed since ${base} but no package was selected.`,
    );
    process.exit(1);
  }
  if (mode === "none") {
    console.log("check:changed: nothing changed");
    return;
  }
  if (mode === "root") {
    console.log(
      `check:changed: ${files.length} file(s) outside apps/ and packages/; running format and docs checks`,
    );
    const status = run("pnpm", ["format:check"]) || run("pnpm", ["docs:check"]);
    process.exit(status);
  }
  console.log(
    `check:changed: ${packages.length} package(s) in scope: ${packages.join(", ")}`,
  );
  process.exit(
    run("pnpm", [
      "exec",
      "turbo",
      "run",
      "lint",
      "check-types",
      "test:changed",
      filter,
    ]),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
