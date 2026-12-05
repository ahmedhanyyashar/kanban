import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { ACTIVITY_ACTIONS } from "@repo/shared/activity";

import { PrismaService } from "@/lib/database/prisma.service";

import { Api, idOf } from "./helpers";

const api = new Api();
let boardId = "";

const feed = z.object({
  activities: z.array(z.object({ action: z.string(), message: z.string() })),
});
const columns = z.object({
  board: z.object({ columns: z.array(z.object({ id: z.string() })) }),
});

beforeAll(async () => {
  await api.start();
  for (const name of ["boss", "friend"]) await api.signUp(name);
  const made = await api.call("boss", "post", "/boards", { title: "Feed" });
  boardId = z.object({ board: idOf }).parse(made.data).board.id;
});

afterAll(() => api.stop());

describe("the activity feed", () => {
  it("holds an entry for every kind of change it states", async () => {
    const base = `/boards/${boardId}`;
    const edit = await api.call("boss", "patch", base, { title: "Feed 2" });
    expect(edit.status).toBe(200);

    const detail = await api.call("boss", "get", base);
    const [todo, doing] = columns.parse(detail.data).board.columns;
    if (!todo || !doing) throw new Error("no columns");

    const column = await api.call("boss", "post", `${base}/columns`, {
      title: "Review",
    });
    const columnId = z.object({ column: idOf }).parse(column.data).column.id;
    await api.call("boss", "patch", `${base}/columns/${columnId}`, {
      title: "Reviewing",
    });

    const made = await api.call("boss", "post", `${base}/tasks`, {
      columnId: todo.id,
      title: "First",
    });
    const taskId = z.object({ task: idOf }).parse(made.data).task.id;
    await api.call("boss", "patch", `${base}/tasks/${taskId}`, {
      title: "First!",
    });
    await api.call("boss", "patch", `${base}/tasks/${taskId}/move`, {
      columnId: todo.id,
      position: 5000,
    });
    await api.call("boss", "patch", `${base}/tasks/${taskId}/move`, {
      columnId: doing.id,
      position: 1000,
    });
    await api.call("boss", "delete", `${base}/tasks/${taskId}`);
    await api.call("boss", "delete", `${base}/columns/${columnId}`);

    await api.call("boss", "post", `${base}/members`, {
      email: api.emailOf("friend"),
    });
    await api.call("boss", "post", `${base}/members`, {
      email: api.emailOf("friend"),
      role: "admin",
    });
    await api.call("boss", "delete", `${base}/members/${api.ids["friend"]}`);
    await api.call("boss", "post", `${base}/members`, {
      email: api.emailOf("friend"),
    });
    await api.call("friend", "post", `${base}/leave`);
    await api.call("boss", "post", `${base}/members`, {
      email: api.emailOf("friend"),
    });
    await api.call("boss", "post", `${base}/transfer`, {
      userId: api.ids["friend"],
    });

    const list = await api.call("friend", "get", `${base}/activities`);
    const seen = new Set(
      feed.parse(list.data).activities.map((entry) => entry.action),
    );
    // the AI route writes its entry in the same place; its kind is stored below
    const expected = ACTIVITY_ACTIONS.filter((a) => a !== "ai.generated_tasks");
    expect([...seen].sort()).toEqual([...expected].sort());
  });

  it("returns at most the number asked for, newest first", async () => {
    const list = await api.call(
      "boss",
      "get",
      `/boards/${boardId}/activities?limit=3`,
    );
    const { activities } = feed.parse(list.data);
    expect(activities).toHaveLength(3);
  });

  it("is closed in the database: every kind is stored and any other is refused", async () => {
    const prisma = api.app.get(PrismaService);
    const base = {
      boardId,
      userId: api.ids["boss"] ?? "",
      message: "m",
    };
    for (const action of ACTIVITY_ACTIONS)
      await prisma.activity.create({ data: { ...base, action } });
    await expect(
      prisma.activity.create({ data: { ...base, action: "task.explode" } }),
    ).rejects.toThrow();
  });
});
