// Fails when a png, jpg, webp or avif file exceeds the byte or width budget of images.config.json.
// Same rules as `tools images check` (the tools repo); `tools images optimize <dir>` shrinks an over-budget file.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import sharp from "sharp";

const EXT = /\.(png|jpe?g|webp|avif)$/i;
const SKIP = new Set([
  "node_modules",
  ".git",
  "dist",
  "dist-e2e",
  ".next",
  ".turbo",
  "coverage",
]);
const root = resolve(process.argv[2] ?? ".");
const configFile = resolve(process.argv[3] ?? join(root, "images.config.json"));
const config = {
  maxBytes: 250_000,
  maxWidth: 1600,
  overrides: {},
  ...(existsSync(configFile)
    ? JSON.parse(readFileSync(configFile, "utf8"))
    : {}),
};

const budgetFor = (rel) => {
  const key = Object.keys(config.overrides)
    .filter((k) => rel === k || rel.startsWith(k.replace(/\/?$/, "/")))
    .sort((a, b) => b.length - a.length)[0];
  return {
    maxBytes: config.maxBytes,
    maxWidth: config.maxWidth,
    ...(key ? config.overrides[key] : {}),
  };
};

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (!SKIP.has(name)) walk(p);
    } else if (EXT.test(name)) files.push(p);
  }
};
walk(root);

let failed = 0;
for (const file of files.sort()) {
  const rel = relative(root, file).split(sep).join("/");
  const b = budgetFor(rel);
  const bytes = statSync(file).size;
  const { width = 0 } = await sharp(file).metadata();
  const reasons = [];
  if (bytes > b.maxBytes) reasons.push(`${bytes} bytes > ${b.maxBytes}`);
  if (width > b.maxWidth) reasons.push(`${width}px > ${b.maxWidth}px`);
  if (reasons.length) {
    failed++;
    console.error(`${rel}: ${reasons.join(", ")}`);
  }
}
if (failed) {
  console.error(
    `${failed} of ${files.length} images over budget; run \`tools images optimize <dir>\` or raise the budget in images.config.json`,
  );
  process.exit(1);
}
console.log(`${files.length} images within budget`);
