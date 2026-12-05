import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { runtimeRoleStatements } from "@/lib/database/runtime-role";

// The throwaway database was migrated by the admin role of the container; the run-time role is made the
// way the deploy guide says, and then tried.
const ROLE = "kanban_app";
const PASSWORD = "run-time-password-1234";

let admin: Client;
let runtime: Client;

beforeAll(async () => {
  const url = process.env["DATABASE_URL"] ?? "";
  admin = new Client({ connectionString: url });
  await admin.connect();
  for (const statement of runtimeRoleStatements(ROLE, PASSWORD))
    await admin.query(statement);

  const asRuntime = new URL(url);
  asRuntime.username = ROLE;
  asRuntime.password = PASSWORD;
  runtime = new Client({ connectionString: asRuntime.toString() });
  await runtime.connect();
});

afterAll(async () => {
  await runtime.end();
  await admin.end();
});

describe("the run-time database role", () => {
  it("reads and writes rows", async () => {
    await runtime.query(`SELECT count(*) FROM board`);
    await runtime.query(`DELETE FROM verification WHERE id = 'none'`);
  });

  it("cannot create, alter or drop anything", async () => {
    await expect(
      runtime.query(`CREATE TABLE planted (id int)`),
    ).rejects.toThrow(/permission denied/);
    await expect(
      runtime.query(`ALTER TABLE board ADD COLUMN planted int`),
    ).rejects.toThrow(/must be owner/);
    await expect(runtime.query(`DROP TABLE task`)).rejects.toThrow(
      /must be owner/,
    );
  });

  it("cannot touch the record of applied migrations", async () => {
    await expect(
      runtime.query(`DELETE FROM _prisma_migrations`),
    ).rejects.toThrow(/permission denied/);
  });

  it("reaches a table a later migration adds", async () => {
    await admin.query(`CREATE TABLE later (id int)`);
    await runtime.query(`INSERT INTO later VALUES (1)`);
  });

  it("refuses a name or password that is not plain", () => {
    expect(() => runtimeRoleStatements("a; DROP", PASSWORD)).toThrow();
    expect(() => runtimeRoleStatements(ROLE, "x'; --")).toThrow();
  });
});
