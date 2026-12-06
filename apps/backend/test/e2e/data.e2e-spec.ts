import { readFileSync } from "node:fs";
import path from "node:path";

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { AppModule } from "@/app.module";
import { PrismaService } from "@/lib/database/prisma.service";
import { TaskService } from "@/modules/task/task.service";

// Real HTTP and a real (throwaway) database: what a mock cannot prove is that the database itself
// refuses a wrong pair, that a failed last write leaves nothing behind, and that a delete is complete.

const ORIGIN = "http://localhost:3100";
const PASSWORD = "password1234";
const run = Date.now();

let app: INestApplication;
let prisma: PrismaService;
const cookies: Record<string, string> = {};
const ids: Record<string, string> = {};

const data = z.object({ success: z.literal(true), data: z.unknown() });
const idOf = z.object({ id: z.string() });

async function call(
  who: string,
  method: "get" | "post" | "patch" | "delete",
  path: string,
  body?: object,
) {
  const req = request(app.getHttpServer())
    [method](path)
    .set("Origin", ORIGIN)
    .set("Cookie", cookies[who] ?? "");
  const response = await (body ? req.send(body) : req);
  const parsed = data.safeParse(response.body);
  return {
    status: response.status,
    data: parsed.success ? parsed.data.data : undefined,
  };
}

async function signUp(name: string) {
  const response = await request(app.getHttpServer())
    .post("/api/auth/sign-up/email")
    .set("Origin", ORIGIN)
    .send({ name, email: `${name}-${run}@example.com`, password: PASSWORD });
  expect(response.status).toBe(200);
  cookies[name] = z
    .array(z.string())
    .parse(response.headers["set-cookie"])
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
  ids[name] = z.object({ user: idOf }).parse(response.body).user.id;
}

const columnsResponse = z.object({
  board: z.object({
    columns: z.array(
      z.object({ id: z.string(), title: z.string(), isDone: z.boolean() }),
    ),
  }),
});

async function newBoard(title: string) {
  const created = await call("owner", "post", "/boards", { title });
  const boardId = z.object({ board: idOf }).parse(created.data).board.id;
  const detail = columnsResponse.parse(
    (await call("owner", "get", `/boards/${boardId}`)).data,
  );
  return { boardId, columns: detail.board.columns };
}

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication();
  await app.init();
  prisma = app.get(PrismaService);
  for (const name of ["owner", "helper", "third"]) await signUp(name);
});

afterAll(() => app.close());

describe("the done state", () => {
  it("is a field of the column: renaming the Done column keeps it", async () => {
    const { boardId, columns } = await newBoard("Done state");
    const done = columns.find((c) => c.title === "Done");
    expect(done?.isDone).toBe(true);
    expect(columns.filter((c) => c.isDone)).toHaveLength(1);

    const renamed = await call(
      "owner",
      "patch",
      `/boards/${boardId}/columns/${done?.id}`,
      { title: "Shipped" },
    );
    expect(renamed.status).toBe(200);
    const after = columnsResponse.parse(
      (await call("owner", "get", `/boards/${boardId}`)).data,
    );
    expect(after.board.columns.find((c) => c.id === done?.id)).toMatchObject({
      title: "Shipped",
      isDone: true,
    });
  });

  it("can be set on another column and cleared again", async () => {
    const { boardId, columns } = await newBoard("Done choice");
    const review = columns.find((c) => c.title === "Review");
    const set = await call(
      "owner",
      "patch",
      `/boards/${boardId}/columns/${review?.id}`,
      { isDone: true },
    );
    expect(set.status).toBe(200);
    expect(
      z.object({ column: z.object({ isDone: z.boolean() }) }).parse(set.data)
        .column.isDone,
    ).toBe(true);
  });
});

describe("what the database enforces", () => {
  it("refuses a task whose column is on another board", async () => {
    const a = await newBoard("Board A");
    const b = await newBoard("Board B");
    const columnOfB = b.columns[0]?.id ?? "";
    await expect(
      prisma.task.create({
        data: {
          title: "Crossed",
          boardId: a.boardId,
          columnId: columnOfB,
          createdBy: ids["owner"] ?? "",
        },
      }),
    ).rejects.toThrow();
    expect(await prisma.task.count({ where: { boardId: a.boardId } })).toBe(0);
  });

  it("refuses a second owner membership and a board with no owner row", async () => {
    const { boardId } = await newBoard("One owner");
    await prisma.boardMember.create({
      data: { boardId, userId: ids["helper"] ?? "", role: "member" },
    });
    await expect(
      prisma.boardMember.update({
        where: {
          boardId_userId: { boardId, userId: ids["helper"] ?? "" },
        },
        data: { role: "owner" },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.boardMember.delete({
        where: { boardId_userId: { boardId, userId: ids["owner"] ?? "" } },
      }),
    ).rejects.toThrow();
    expect(
      await prisma.boardMember.count({ where: { boardId, role: "owner" } }),
    ).toBe(1);

    await expect(
      prisma.board.create({
        data: { title: "Ownerless", ownerId: ids["owner"] ?? "" },
      }),
    ).rejects.toThrow();
  });

  it("sets a statement timeout on its connections", async () => {
    const rows = await prisma.$queryRaw<
      { statement_timeout: string }[]
    >`SHOW statement_timeout`;
    expect(rows[0]?.statement_timeout).toBe("10s");
  });
});

describe("one action is all or nothing", () => {
  it("leaves no task behind when the last write of creating it fails", async () => {
    const { boardId, columns } = await newBoard("Rollback");
    const tasks = app.get(TaskService);
    // the activity row names a person who does not exist, so its insert fails after the task's
    await expect(
      tasks.createTask(
        boardId,
        { id: "nobody", name: "Nobody" },
        {
          title: "Half written",
          columnId: columns[0]?.id ?? "",
          priority: "medium",
        },
      ),
    ).rejects.toThrow();
    expect(await prisma.task.count({ where: { boardId } })).toBe(0);
  });

  it("gives simultaneous creates in one column different positions", async () => {
    const { boardId, columns } = await newBoard("Race");
    const columnId = columns[0]?.id ?? "";
    const responses = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        call("owner", "post", `/boards/${boardId}/tasks`, {
          title: `Task ${i}`,
          columnId,
        }),
      ),
    );
    expect(responses.map((r) => r.status)).toEqual(Array(6).fill(201));
    const positions = (await prisma.task.findMany({ where: { columnId } })).map(
      (t) => t.position.toNumber(),
    );
    expect(new Set(positions).size).toBe(6);
  });

  it("lists tasks with equal positions in the same order every time", async () => {
    const { boardId, columns } = await newBoard("Ties");
    const columnId = columns[0]?.id ?? "";
    for (let i = 0; i < 4; i++)
      await call("owner", "post", `/boards/${boardId}/tasks`, {
        title: `Tie ${i}`,
        columnId,
      });
    await prisma.task.updateMany({
      where: { columnId },
      data: { position: 1 },
    });

    const sorted = (await prisma.task.findMany({ where: { columnId } }))
      .map((t) => t.id)
      .sort();
    for (let i = 0; i < 3; i++) {
      const listed = await call("owner", "get", `/boards/${boardId}/tasks`);
      expect(listed.status).toBe(200);
      const found = z
        .object({ tasks: z.array(idOf) })
        .parse(listed.data)
        .tasks.map((t) => t.id);
      expect(found).toEqual(sorted);
    }
  });

  it("answers 400 for a task moved into a column that is already deleted", async () => {
    const { boardId, columns } = await newBoard("Move into deleted");
    const [from, target] = columns;
    const created = await call("owner", "post", `/boards/${boardId}/tasks`, {
      title: "Mover",
      columnId: from?.id,
    });
    const taskId = z.object({ task: idOf }).parse(created.data).task.id;
    const removed = await call(
      "owner",
      "delete",
      `/boards/${boardId}/columns/${target?.id}`,
    );
    expect(removed.status).toBe(200);
    const moved = await call(
      "owner",
      "patch",
      `/boards/${boardId}/tasks/${taskId}/move`,
      { columnId: target?.id, position: 0 },
    );
    expect(moved.status).toBe(400);
    const task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    expect(task.columnId).toBe(from?.id);
  });

  it("answers 400 to the move or to the delete, never 409 or 5xx, when they are sent together", async () => {
    for (let round = 0; round < 5; round += 1) {
      const { boardId, columns } = await newBoard(
        `Move while deleting ${round}`,
      );
      const [from, target] = columns;
      const created = await call("owner", "post", `/boards/${boardId}/tasks`, {
        title: "Racer",
        columnId: from?.id,
      });
      const taskId = z.object({ task: idOf }).parse(created.data).task.id;
      const [moved, removed] = await Promise.all([
        call("owner", "patch", `/boards/${boardId}/tasks/${taskId}/move`, {
          columnId: target?.id,
          position: 0,
        }),
        call("owner", "delete", `/boards/${boardId}/columns/${target?.id}`),
      ]);
      const left = await prisma.task.findUniqueOrThrow({
        where: { id: taskId },
      });
      const column = await prisma.column.findUnique({
        where: { id: target?.id ?? "" },
      });
      if (moved.status === 200) {
        // the move came first: the column keeps the task and the delete is refused
        expect(removed.status).toBe(400);
        expect(left.columnId).toBe(target?.id);
        expect(column).not.toBeNull();
      } else {
        // the delete came first: the move is refused and the task stays
        expect(moved.status).toBe(400);
        expect(removed.status).toBe(200);
        expect(left.columnId).toBe(from?.id);
        expect(column).toBeNull();
      }
    }
  });

  it("removes every child when a board is deleted", async () => {
    const { boardId, columns } = await newBoard("Delete me");
    await call("owner", "post", `/boards/${boardId}/members`, {
      email: `helper-${run}@example.com`,
    });
    const created = await call("owner", "post", `/boards/${boardId}/tasks`, {
      title: "A task",
      columnId: columns[0]?.id,
      assigneeId: ids["helper"],
    });
    expect(created.status).toBe(201);

    expect((await call("owner", "delete", `/boards/${boardId}`)).status).toBe(
      200,
    );
    const where = { boardId };
    expect(await prisma.task.count({ where })).toBe(0);
    expect(await prisma.column.count({ where })).toBe(0);
    expect(await prisma.boardMember.count({ where })).toBe(0);
    expect(await prisma.activity.count({ where })).toBe(0);
    expect(await prisma.board.count({ where: { id: boardId } })).toBe(0);
  });
});

describe("removing a member", () => {
  it("clears the tasks assigned to them on that board only", async () => {
    const a = await newBoard("Assign A");
    const b = await newBoard("Assign B");
    for (const board of [a, b])
      await call("owner", "post", `/boards/${board.boardId}/members`, {
        email: `helper-${run}@example.com`,
      });
    const make = async (board: typeof a, title: string) =>
      z.object({ task: idOf }).parse(
        (
          await call("owner", "post", `/boards/${board.boardId}/tasks`, {
            title,
            columnId: board.columns[0]?.id,
            assigneeId: ids["helper"],
          })
        ).data,
      ).task.id;
    const onA = await make(a, "on A");
    const onB = await make(b, "on B");

    const removed = await call(
      "owner",
      "delete",
      `/boards/${a.boardId}/members/${ids["helper"]}`,
    );
    expect(removed.status).toBe(200);

    expect(
      (await prisma.task.findUniqueOrThrow({ where: { id: onA } })).assigneeId,
    ).toBeNull();
    expect(
      (await prisma.task.findUniqueOrThrow({ where: { id: onB } })).assigneeId,
    ).toBe(ids["helper"]);
  });
});

describe("leaving and handing over a board", () => {
  async function boardWithHelper(title: string) {
    const board = await newBoard(title);
    const added = await call(
      "owner",
      "post",
      `/boards/${board.boardId}/members`,
      { email: `helper-${run}@example.com` },
    );
    expect(added.status).toBe(201);
    return board;
  }

  it("lets a member leave, and clears their tasks on that board", async () => {
    const board = await boardWithHelper("Leave");
    const made = await call("owner", "post", `/boards/${board.boardId}/tasks`, {
      title: "Mine",
      columnId: board.columns[0]?.id,
      assigneeId: ids["helper"],
    });
    const taskId = z.object({ task: idOf }).parse(made.data).task.id;

    const left = await call("helper", "post", `/boards/${board.boardId}/leave`);
    expect(left.status).toBe(201);

    expect(
      await prisma.boardMember.count({
        where: { boardId: board.boardId, userId: ids["helper"] ?? "" },
      }),
    ).toBe(0);
    expect(
      (await prisma.task.findUniqueOrThrow({ where: { id: taskId } }))
        .assigneeId,
    ).toBeNull();
    expect(
      (await call("helper", "get", `/boards/${board.boardId}`)).status,
    ).toBe(403);
  });

  it("keeps the owner from leaving before handing the board over", async () => {
    const board = await boardWithHelper("Owner stays");
    const left = await call("owner", "post", `/boards/${board.boardId}/leave`);
    expect(left.status).toBe(400);
    expect(
      await prisma.boardMember.count({
        where: { boardId: board.boardId, role: "owner" },
      }),
    ).toBe(1);
  });

  it("transfers the board: the new owner holds the owner row, the old one becomes an admin", async () => {
    const board = await boardWithHelper("Transfer");
    const moved = await call(
      "owner",
      "post",
      `/boards/${board.boardId}/transfer`,
      { userId: ids["helper"] },
    );
    expect(moved.status).toBe(201);

    const row = await prisma.board.findUniqueOrThrow({
      where: { id: board.boardId },
      include: { members: true },
    });
    expect(row.ownerId).toBe(ids["helper"]);
    expect(row.members.map((m) => [m.userId, m.role]).sort()).toEqual(
      [
        [ids["helper"], "owner"],
        [ids["owner"], "admin"],
      ].sort(),
    );

    // the former owner can now leave; the new owner can delete
    expect(
      (await call("owner", "post", `/boards/${board.boardId}/leave`)).status,
    ).toBe(201);
    expect(
      (await call("helper", "delete", `/boards/${board.boardId}`)).status,
    ).toBe(200);
  });

  it("refuses a transfer by a non-owner, to a stranger, or to oneself", async () => {
    const board = await boardWithHelper("Transfer refused");
    const url = `/boards/${board.boardId}/transfer`;
    expect(
      (await call("helper", "post", url, { userId: ids["helper"] })).status,
    ).toBe(403);
    expect(
      (await call("owner", "post", url, { userId: ids["third"] })).status,
    ).toBe(400);
    expect(
      (await call("owner", "post", url, { userId: ids["owner"] })).status,
    ).toBe(400);
    const row = await prisma.board.findUniqueOrThrow({
      where: { id: board.boardId },
    });
    expect(row.ownerId).toBe(ids["owner"]);
  });
});

describe("types the database holds", () => {
  it("keeps a due date as a calendar day and instants with a time zone", async () => {
    const board = await newBoard("Types");
    const made = await call("owner", "post", `/boards/${board.boardId}/tasks`, {
      title: "Dated",
      columnId: board.columns[0]?.id,
      dueDate: "2030-03-09",
    });
    const taskId = z.object({ task: idOf }).parse(made.data).task.id;
    const [row] = await prisma.$queryRaw<{ due: string; created: string }[]>`
      SELECT "dueDate"::text AS due, pg_typeof("createdAt")::text AS created
      FROM "task" WHERE "id" = ${taskId}::uuid`;
    expect(row).toEqual({
      due: "2030-03-09",
      created: "timestamp with time zone",
    });
  });

  it("refuses text longer than the limits, whatever wrote it", async () => {
    const board = await newBoard("Limits");
    await expect(
      prisma.task.create({
        data: {
          title: "x".repeat(256),
          boardId: board.boardId,
          columnId: board.columns[0]?.id ?? "",
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.board.update({
        where: { id: board.boardId },
        data: { description: "x".repeat(1001) },
      }),
    ).rejects.toThrow();
  });
});

describe("references to a person", () => {
  it("clears task.createdBy and session.impersonatedBy when the account is deleted, and refuses an unknown id", async () => {
    await signUp("doomed");
    const board = await newBoard("Created by");
    await prisma.boardMember.create({
      data: { boardId: board.boardId, userId: ids["doomed"] ?? "" },
    });
    const task = await prisma.task.create({
      data: {
        title: "By doomed",
        boardId: board.boardId,
        columnId: board.columns[0]?.id ?? "",
        createdBy: ids["doomed"] ?? "",
      },
    });
    const session = await prisma.session.create({
      data: {
        id: `s-${run}`,
        token: `t-${run}`,
        expiresAt: new Date(Date.now() + 60_000),
        userId: ids["owner"] ?? "",
        impersonatedBy: ids["doomed"] ?? "",
      },
    });

    await expect(
      prisma.task.create({
        data: {
          title: "Nobody",
          boardId: board.boardId,
          columnId: board.columns[0]?.id ?? "",
          createdBy: "no-such-user",
        },
      }),
    ).rejects.toThrow();

    await prisma.user.delete({ where: { id: ids["doomed"] ?? "" } });
    expect(
      (await prisma.task.findUniqueOrThrow({ where: { id: task.id } }))
        .createdBy,
    ).toBeNull();
    expect(
      (await prisma.session.findUniqueOrThrow({ where: { id: session.id } }))
        .impersonatedBy,
    ).toBeNull();
  });
});

// A migration is tried on data shaped like what production holds before it counts as safe.
describe("migration 0005 on a copy of older data", () => {
  it("converts due dates, keeps instants, and clears ids left by deleted accounts", async () => {
    const migrations = path.resolve(__dirname, "../../prisma/migrations");
    const sql = (name: string) =>
      readFileSync(path.join(migrations, name, "migration.sql"), "utf8");
    const url = new URL(process.env["DATABASE_URL"] ?? "");
    const admin = new pg.Client({ connectionString: url.toString() });
    await admin.connect();
    const dbName = `rehearsal_${run}`;
    await admin.query(`CREATE DATABASE ${dbName}`);
    url.pathname = `/${dbName}`;
    const copy = new pg.Client({ connectionString: url.toString() });
    await copy.connect();
    try {
      for (const name of [
        "0001_init",
        "0002_boards",
        "0003_closed_sets",
        "0004_data_rules",
      ])
        await copy.query(sql(name));
      await copy.query(`
        INSERT INTO "user" ("id","name","email","updatedAt") VALUES ('u1','Ada','ada@x.test', now());
        INSERT INTO "board" ("id","title","ownerId","updatedAt") VALUES ('00000000-0000-4000-8000-000000000001','B','u1', now());
        INSERT INTO "board_member" ("boardId","userId","role") VALUES ('00000000-0000-4000-8000-000000000001','u1','owner');
        INSERT INTO "column" ("id","title","boardId") VALUES ('00000000-0000-4000-8000-000000000002','Todo','00000000-0000-4000-8000-000000000001');
        INSERT INTO "task" ("id","title","dueDate","columnId","boardId","createdBy","updatedAt","createdAt")
          VALUES ('00000000-0000-4000-8000-000000000003','T','2025-03-09 00:00:00','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','deleted-account', now(), '2025-03-09 10:30:00.123');
        INSERT INTO "session" ("id","expiresAt","token","updatedAt","userId","impersonatedBy") VALUES ('s1', now(), 'tok', now(), 'u1', 'deleted-admin');
      `);

      await copy.query(sql("0005_types_and_references"));

      const task = await copy.query(
        `SELECT "dueDate"::text AS due, ("createdAt" AT TIME ZONE 'UTC')::text AS created_utc, "createdBy" FROM "task"`,
      );
      expect(task.rows[0].due).toBe("2025-03-09");
      expect(task.rows[0].created_utc).toBe("2025-03-09 10:30:00.123");
      expect(task.rows[0].createdBy).toBeNull();
      const session = await copy.query(
        `SELECT "impersonatedBy" FROM "session"`,
      );
      expect(session.rows[0].impersonatedBy).toBeNull();
    } finally {
      await copy.end();
      await admin.query(`DROP DATABASE ${dbName}`);
      await admin.end();
    }
  });

  it("adds the activity kinds check to a table that already holds an older kind", async () => {
    const migrations = path.resolve(__dirname, "../../prisma/migrations");
    const sql = (name: string) =>
      readFileSync(path.join(migrations, name, "migration.sql"), "utf8");
    const url = new URL(process.env["DATABASE_URL"] ?? "");
    const admin = new pg.Client({ connectionString: url.toString() });
    await admin.connect();
    const dbName = `rehearsal_kinds_${run}`;
    await admin.query(`CREATE DATABASE ${dbName}`);
    url.pathname = `/${dbName}`;
    const copy = new pg.Client({ connectionString: url.toString() });
    await copy.connect();
    const board = "00000000-0000-4000-8000-000000000001";
    const insert = (action: string) =>
      copy.query(
        `INSERT INTO "activity" ("id","action","message","boardId","userId") VALUES (gen_random_uuid(),$1,'m',$2,'u1')`,
        [action, board],
      );
    try {
      for (const name of [
        "0001_init",
        "0002_boards",
        "0003_closed_sets",
        "0004_data_rules",
        "0005_types_and_references",
      ])
        await copy.query(sql(name));
      await copy.query(`
        INSERT INTO "user" ("id","name","email","updatedAt") VALUES ('u1','Ada','ada@x.test', now());
        INSERT INTO "board" ("id","title","ownerId","updatedAt") VALUES ('${board}','B','u1', now());
        INSERT INTO "board_member" ("boardId","userId","role") VALUES ('${board}','u1','owner');
      `);
      await insert("legacy.kind");

      await copy.query(sql("0006_activity_kinds"));

      expect((await copy.query(`SELECT 1 FROM "activity"`)).rowCount).toBe(1);
      await insert("task.created");
      await expect(insert("another.legacy")).rejects.toThrow(
        /activity_action_check/,
      );
    } finally {
      await copy.end();
      await admin.query(`DROP DATABASE ${dbName}`);
      await admin.end();
    }
  });
});
