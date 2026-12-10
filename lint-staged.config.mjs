import { relative, sep } from "node:path";

// Prettier on every staged file, then ESLint (no warnings) in the package each file belongs to.
const packages = ["apps/backend", "apps/web", "packages/ui"];

// Windows limits a command line to about 8000 characters, so each step gets
// its files in chunks that stay under the limit.
const MAX_LENGTH = 6000;

function chunk(items) {
  const groups = [];
  let current = [];
  let length = 0;
  for (const item of items) {
    if (current.length > 0 && length + item.length + 1 > MAX_LENGTH) {
      groups.push(current);
      current = [];
      length = 0;
    }
    current.push(item);
    length += item.length + 1;
  }
  if (current.length > 0) groups.push(current);
  return groups.map((group) => group.join(" "));
}

function each(command, items) {
  return chunk(items).map((group) => `${command} ${group}`);
}

export default {
  "*.{js,jsx,ts,tsx,mjs,json,md}": (files) =>
    each(
      "prettier --write",
      files.map((file) => `"${file}"`),
    ),
  "*.{js,jsx,ts,tsx,mjs}": (files) => {
    const byPackage = new Map();
    for (const file of files) {
      const path = relative(process.cwd(), file).split(sep).join("/");
      const dir = packages.find((p) => path.startsWith(`${p}/`));
      if (!dir) continue;
      byPackage.set(dir, [
        ...(byPackage.get(dir) ?? []),
        `"${path.slice(dir.length + 1)}"`,
      ]);
    }
    return [...byPackage].flatMap(([dir, list]) =>
      each(
        `pnpm --dir ${dir} exec eslint --max-warnings 0 --no-warn-ignored`,
        list,
      ),
    );
  },
};
