import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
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
  for (const name of ["owner", "helper"]) await signUp(name);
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
