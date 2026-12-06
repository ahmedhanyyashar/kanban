// Fails when the built web app is heavier than its budget (sizes are gzipped).
// Run after `pnpm --filter web build`.
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const ENTRY_BUDGET_KB = 190;
const CHUNK_BUDGET_KB = 60;

const dist = join(import.meta.dirname, "..", "apps", "web", "dist");
const assets = join(dist, "assets");
const html = readFileSync(join(dist, "index.html"), "utf8");
const entry = /src="\/assets\/([^"]+\.js)"/.exec(html)?.[1];
if (!entry) {
  console.error("bundle: no entry script found in dist/index.html");
  process.exit(1);
}

const kb = (file) => gzipSync(readFileSync(join(assets, file))).length / 1024;
const failures = [];
let chunks = 0;
for (const file of readdirSync(assets).filter((f) => f.endsWith(".js"))) {
  chunks += 1;
  const size = kb(file);
  const budget = file === entry ? ENTRY_BUDGET_KB : CHUNK_BUDGET_KB;
  console.log(`${file}: ${size.toFixed(1)} KB gzip (budget ${budget})`);
  if (size > budget)
    failures.push(`${file} is ${size.toFixed(1)} KB gzip, budget ${budget} KB`);
}
if (chunks < 8)
  failures.push(`only ${chunks} script chunks: routes are not split`);
if (failures.length) {
  console.error(`bundle budget exceeded:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("bundle: within budget");
