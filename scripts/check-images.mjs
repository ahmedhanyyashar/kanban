// The one source of the image budget rules: find png, jpg, webp and avif files over a byte or width budget.
// Imports only node and sharp. `tools images install <repo>` copies this file to scripts/check-images.mjs of a
// product repo, which runs it as `node scripts/check-images.mjs [dir] [config]`; the tools library imports it.
// Edit it here only; `tools images install <repo> --check` fails on a repo copy that differs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".avif"]);
const SKIP = new Set(["node_modules", ".git", "dist", "dist-e2e", ".next", ".turbo", "coverage"]);
sharp.cache(false); // Windows keeps cached files open, which blocks the in-place rewrite
export const DEFAULT_CONFIG = { maxBytes: 250_000, maxWidth: 1600, overrides: {} };

/**
 * Reads the config: { maxBytes, maxWidth, overrides: { "<path prefix or file>": { maxBytes?, maxWidth? } } }.
 * Override keys are paths relative to the directory the config sits in; the longest matching key wins.
 *
 * @param {string} [file] - The config path; a missing file gives the defaults.
 * @returns {{ maxBytes: number, maxWidth: number, overrides: Record<string, { maxBytes?: number, maxWidth?: number }>, base: string }}
 */
export function loadConfig(file) {
  const base = file ? path.dirname(path.resolve(file)) : process.cwd();
  if (!file || !fs.existsSync(file)) return { ...DEFAULT_CONFIG, base };
  return { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(file, "utf8")), base };
}

/** The budget of a file: the defaults, replaced by the longest override whose key is the file or a folder above it. */
export function budgetFor(config, file) {
  const rel = path.relative(config.base, path.resolve(file)).split(path.sep).join("/");
  const key = Object.keys(config.overrides ?? {})
    .filter((k) => rel === k || rel.startsWith(k.replace(/\/?$/, "/")))
    .sort((a, b) => b.length - a.length)[0];
  return { maxBytes: config.maxBytes, maxWidth: config.maxWidth, ...(key ? config.overrides[key] : {}) };
}

function listImages(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) {
        if (!SKIP.has(e.name)) walk(path.join(d, e.name));
      } else if (EXT.has(path.extname(e.name).toLowerCase())) out.push(path.join(d, e.name));
    }
  };
  walk(dir);
  return out.sort();
}

/**
 * Lists the images under a directory that exceed their budget.
 *
 * @returns {Promise<{ checked: number, over: Array<{ file: string, bytes: number, width: number, maxBytes: number, maxWidth: number, reasons: string[] }> }>}
 */
export async function checkImages(dir, config) {
  const over = [];
  const files = listImages(dir);
  for (const file of files) {
    const bytes = fs.statSync(file).size;
    const { width = 0 } = await sharp(file).metadata();
    const b = budgetFor(config, file);
    const reasons = [];
    if (bytes > b.maxBytes) reasons.push(`${bytes} bytes > ${b.maxBytes}`);
    if (width > b.maxWidth) reasons.push(`${width}px > ${b.maxWidth}px`);
    if (reasons.length) over.push({ file, bytes, width, ...b, reasons });
  }
  return { checked: files.length, over };
}

// Run as a script: node check-images.mjs [dir] [config]
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(process.argv[2] ?? ".");
  const config = loadConfig(path.resolve(process.argv[3] ?? path.join(root, "images.config.json")));
  const { checked, over } = await checkImages(root, config);
  for (const o of over) console.error(`${path.relative(root, o.file).split(path.sep).join("/")}: ${o.reasons.join(", ")}`);
  if (over.length) {
    console.error(`${over.length} of ${checked} images over budget; run \`tools images optimize <dir>\` or raise the budget in images.config.json`);
    process.exit(1);
  }
  console.log(`${checked} images within budget`);
}
