// Checks the Markdown documents:
// - every path in the codemap of docs/architecture.md exists, and every app, package, web feature
//   and API module has a row, so the map cannot fall behind the code;
// - every relative link points at a file that exists, and every #anchor at a heading in it;
// - every mermaid diagram is well formed (a known type, balanced brackets and quotes).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const problems = [];
const fail = (message) => problems.push(message);
const slash = (p) => normalize(p).replaceAll("\\", "/");

// --- The codemap ---------------------------------------------------------------------------

const mapFile = "docs/architecture.md";
const map = readFileSync(mapFile, "utf8");
const codemap = map.split(/^## /m).find((s) => s.startsWith("Codemap")) ?? "";
if (!codemap) fail(`${mapFile} has no Codemap section`);

const listed = new Set();
let base = ".";
let previous = ".";
for (const line of codemap.split("\n")) {
  const heading = /^### `([^`]+)`/.exec(line);
  if (heading) {
    base = heading[1];
    listed.add(slash(base));
  } else if (line.startsWith("### ")) base = ".";
  if (!line.startsWith("|") || /^\|\s*(-|Path\b)/.test(line)) continue;
  const firstCell = line.split("|")[1] ?? "";
  for (const [, token] of firstCell.matchAll(/`([^`]+)`/g)) {
    const candidates = [
      join(base, token),
      token,
      join(dirname(previous), token),
    ].map(slash);
    const found = candidates.find((c) => existsSync(c));
    if (found === undefined) {
      fail(
        `${mapFile}: codemap path \`${token}\` (under ${base}) does not exist`,
      );
    } else {
      listed.add(found);
      previous = found;
    }
  }
}

for (const root of [
  "apps",
  "packages",
  "apps/web/src/features",
  "apps/backend/src/modules",
]) {
  if (!existsSync(root)) continue;
  for (const name of readdirSync(root)) {
    const path = `${root}/${name}`;
    if (name === "node_modules" || !statSync(path).isDirectory()) continue;
    if (!listed.has(path))
      fail(`${mapFile}: ${path} has no row in the codemap`);
  }
}

// --- Links and diagrams --------------------------------------------------------------------

const files = execFileSync("git", ["ls-files", "*.md"], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean)
  .filter((f) => existsSync(f));

const slugOf = (heading) =>
  heading
    .replace(/`/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .trim()
    .replaceAll(" ", "-");

const anchorsCache = new Map();
const anchorsOf = (file) => {
  if (!anchorsCache.has(file)) {
    const text = readFileSync(file, "utf8").replace(/^```[\s\S]*?^```/gm, "");
    const slugs = new Set();
    for (const [, h] of text.matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
      slugs.add(slugOf(h));
    }
    anchorsCache.set(file, slugs);
  }
  return anchorsCache.get(file);
};

const diagramTypes =
  /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|gantt|pie|journey|mindmap|timeline)\b/;

function checkDiagram(file, source, index) {
  const label = `${file}: diagram ${index}`;
  const body = source
    .split("\n")
    .filter((l) => l.trim() && !l.trim().startsWith("%%"));
  if (body.length < 2 || !diagramTypes.test(body[0].trim())) {
    fail(`${label} has no known diagram type on its first line`);
    return;
  }
  if ((source.match(/"/g) ?? []).length % 2 !== 0)
    fail(`${label} has an unclosed quote`);
  if (!/^(flowchart|graph)\b/.test(body[0].trim())) return; // other types use brackets in text
  const stack = [];
  const pairs = { ")": "(", "]": "[", "}": "{" };
  let inQuote = false;
  for (const ch of source) {
    if (ch === '"') inQuote = !inQuote;
    if (inQuote) continue;
    if ("([{".includes(ch)) stack.push(ch);
    else if (ch in pairs && stack.pop() !== pairs[ch]) {
      fail(`${label} has an unbalanced "${ch}"`);
      return;
    }
  }
  if (stack.length > 0) fail(`${label} has an unclosed "${stack.at(-1)}"`);
}

for (const file of files) {
  const text = readFileSync(file, "utf8");
  let index = 0;
  for (const [, source] of text.matchAll(/^```mermaid\n([\s\S]*?)^```/gm)) {
    checkDiagram(file, source, ++index);
  }
  const prose = text
    .replace(/^```[\s\S]*?^```/gm, "")
    .replace(/`[^`\n]*`/g, "");
  for (const [, target] of prose.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue; // an address on the web, or mailto
    const [path = "", anchor] = target.split("#");
    const resolved = path === "" ? file : slash(join(dirname(file), path));
    if (!existsSync(resolved)) {
      fail(`${file}: link to ${target} points at a missing file`);
    } else if (
      anchor &&
      resolved.endsWith(".md") &&
      !anchorsOf(resolved).has(anchor)
    ) {
      fail(`${file}: link to ${target} points at a missing heading`);
    }
  }
}

if (problems.length > 0) {
  console.error(
    `Document problems:\n${problems.map((p) => `  - ${p}`).join("\n")}`,
  );
  process.exit(1);
}
console.log(
  `The codemap matches the tree; links and diagrams are sound in ${files.length} documents.`,
);
