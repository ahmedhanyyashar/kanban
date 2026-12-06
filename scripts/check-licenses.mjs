// Fails when a production dependency carries a license outside the allowed list (strong copyleft, or none/unknown).
// Weak copyleft (MPL, EPL) is allowed: the packages are used unmodified.
import { execFileSync } from "node:child_process";

const allowed = new Set([
  "0BSD",
  "Apache-2.0",
  "BlueOak-1.0.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "CC-BY-4.0",
  "CC0-1.0",
  "EPL-2.0",
  "ISC",
  "MIT",
  "MPL-2.0",
  "PSF-2.0",
  "Python-2.0",
  "Unlicense",
]);

function unknownLicenses(byLicense) {
  const bad = [];
  for (const [license, packages] of Object.entries(byLicense)) {
    // "A OR B" is fine when one side is allowed; "A and B" needs both
    const ok = /\sOR\s/.test(license)
      ? license
          .replace(/[()]/g, "")
          .split(/\sOR\s/)
          .some((l) => allowed.has(l.trim()))
      : license
          .replace(/[()]/g, "")
          .split(/\s(?:and|AND)\s/)
          .every((l) => allowed.has(l.trim()));
    if (!ok) bad.push({ license, packages: packages.map((p) => p.name) });
  }
  return bad;
}

const out = execFileSync("pnpm", ["licenses", "list", "--prod", "--json"], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
  shell: process.platform === "win32",
});
const bad = unknownLicenses(JSON.parse(out));
if (bad.length > 0) {
  console.error("Licenses outside the allowed list:");
  for (const b of bad)
    console.error(`  ${b.license}: ${b.packages.join(", ")}`);
  process.exit(1);
}
console.log("All production dependency licenses are allowed.");
