// Fails when a migration holds a statement that destroys data, rewrites a table under a lock, or adds a
// required column without a default, unless the file says why that is safe on its own line:
//   -- migration-lint: allow <reason>
// An applied migration cannot be edited (its checksum is recorded), so the ones that predate this check
// are listed in REVIEWED instead.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const dir = "apps/backend/prisma/migrations";
const REVIEWED = new Set([
  "0001_init",
  "0002_boards",
  "0003_closed_sets",
  "0004_data_rules",
]);

const RULES = [
  [/\bDROP\s+TABLE\b/i, "drops a table"],
  [/\bDROP\s+COLUMN\b/i, "drops a column"],
  [/\bTRUNCATE\b/i, "truncates a table"],
  [/\bDELETE\s+FROM\b(?![^;]*\bWHERE\b)/i, "deletes every row of a table"],
  [
    /\bALTER\s+COLUMN\b[^;]*\bSET\s+DATA\s+TYPE\b/i,
    "changes a column type (rewrites the table under a lock)",
  ],
  [
    /\bALTER\s+COLUMN\b[^;]*\bSET\s+NOT\s+NULL\b/i,
    "makes a column required (scans the table under a lock)",
  ],
  [
    /\bRENAME\b/i,
    "renames a table or column (breaks the version still running)",
  ],
  [
    /\bADD\s+COLUMN\b(?![^,;]*\bDEFAULT\b)[^,;]*\bNOT\s+NULL\b/i,
    "adds a required column with no default",
  ],
];

const problems = [];
for (const name of readdirSync(dir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()) {
  if (REVIEWED.has(name)) continue;
  const sql = readFileSync(path.join(dir, name, "migration.sql"), "utf8");
  if (/^--\s*migration-lint:\s*allow\s+\S+/im.test(sql)) continue;
  const code = sql.replace(/--.*$/gm, "");
  for (const [pattern, why] of RULES) {
    if (pattern.test(code)) problems.push(`${name}: ${why}`);
  }
}

if (problems.length > 0) {
  console.error(
    `Migration lint failed:\n- ${problems.join("\n- ")}\nSplit it (expand, then contract) or add "-- migration-lint: allow <reason>" to the file.`,
  );
  process.exit(1);
}
console.log(
  "Migrations: no destructive, locking or required-without-default statement left unexplained.",
);
