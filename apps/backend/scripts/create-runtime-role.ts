import { Client } from "pg";

import { runtimeRoleStatements } from "@/lib/database/runtime-role";

// Run as the role that applies migrations: MIGRATION_DATABASE_URL (or DATABASE_URL) and RUNTIME_DB_PASSWORD.
const url =
  process.env["MIGRATION_DATABASE_URL"] ?? process.env["DATABASE_URL"];
const password = process.env["RUNTIME_DB_PASSWORD"];
const role = process.env["RUNTIME_DB_ROLE"] ?? "kanban_app";
if (!url || !password)
  throw new Error("MIGRATION_DATABASE_URL and RUNTIME_DB_PASSWORD must be set");

async function main() {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    for (const statement of runtimeRoleStatements(role, password ?? ""))
      await client.query(statement);
    console.log(
      `role ${role} can read and write rows and cannot change the schema`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
