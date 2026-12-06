import { relative, sep } from "node:path";

// Prettier on every staged file, then ESLint (no warnings) in the package each file belongs to.
const packages = ["apps/backend", "apps/web", "packages/ui"];

export default {
  "*.{js,jsx,ts,tsx,mjs,json,md}": "prettier --write",
  "*.{js,jsx,ts,tsx,mjs}": (files) => {
    const byPackage = new Map();
    for (const file of files) {
      const path = relative(process.cwd(), file).split(sep).join("/");
      const dir = packages.find((p) => path.startsWith(`${p}/`));
      if (!dir) continue;
      byPackage.set(dir, [
        ...(byPackage.get(dir) ?? []),
        path.slice(dir.length + 1),
      ]);
    }
    return [...byPackage].map(
      ([dir, list]) =>
        `pnpm --dir ${dir} exec eslint --max-warnings 0 --no-warn-ignored ${list.join(" ")}`,
    );
  },
};
