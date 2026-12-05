import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { Api, idOf } from "./helpers";

// A task or column id of one board, sent under the path of another board the person is on.

const api = new Api();
const boardId: Record<string, string> = {};
const columnIds: Record<string, string[]> = {};
const taskIds: Record<string, string> = {};

const boardDetail = z.object({
  board: z.object({
    id: z.string(),
    title: z.string(),
    description: z.string().nullable().optional(),
    color: z.string().nullable().optional(),
    columns: z.array(
      z.object({ id: z.string(), title: z.string(), position: z.number() }),
    ),
  }),
});

async function makeBoard(who: string, title: string) {
  const made = await api.call(who, "post", "/boards", { title });
  expect(made.status).toBe(201);
  const id = z.object({ board: idOf }).parse(made.data).board.id;
  const detail = await api.call(who, "get", `/boards/${id}`);
  boardId[title] = id;
  columnIds[title] = boardDetail
    .parse(detail.data)
    .board.columns.map((c) => c.id);
  return id;
}

beforeAll(async () => {
  await api.start();
  await api.signUp("alice");
  await api.signUp("bob");
  await makeBoard("alice", "Alpha");
  await makeBoard("bob", "Beta");
  const made = await api.call(
    "bob",
    "post",
    `/boards/${boardId["Beta"]}/tasks`,
    {
      columnId: columnIds["Beta"]?.[0],
      title: "Bob's task",
    },
  );
  expect(made.status).toBe(201);
  taskIds["Beta"] = z.object({ task: idOf }).parse(made.data).task.id;
});

afterAll(() => api.stop());

describe("an id that belongs to another board", () => {
  // bob is on Beta too, but under Alpha's path every Beta id must be unknown
  const alpha = () => `/boards/${boardId["Alpha"]}`;

  it("is not found when changed, moved or deleted as a task", async () => {
    const task = taskIds["Beta"];
    expect(
      (
        await api.call("alice", "patch", `${alpha()}/tasks/${task}`, {
          title: "x",
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await api.call("alice", "patch", `${alpha()}/tasks/${task}/move`, {
          columnId: columnIds["Alpha"]?.[0],
          position: 0,
        })
      ).status,
    ).toBe(404);
    expect(
      (await api.call("alice", "delete", `${alpha()}/tasks/${task}`)).status,
    ).toBe(404);
  });

  it("is not found when changed or deleted as a column", async () => {
    const column = columnIds["Beta"]?.[0];
    expect(
      (
        await api.call("alice", "patch", `${alpha()}/columns/${column}`, {
          title: "x",
        })
      ).status,
    ).toBe(404);
    expect(
      (await api.call("alice", "delete", `${alpha()}/columns/${column}`))
        .status,
    ).toBe(404);
  });

  it("does not appear in the other board's task list, and nothing changed", async () => {
    const list = await api.call("alice", "get", `${alpha()}/tasks`);
    expect(JSON.stringify(list.data)).not.toContain(taskIds["Beta"]);
    const beta = await api.call(
      "bob",
      "get",
      `/boards/${boardId["Beta"]}/tasks`,
    );
    expect(JSON.stringify(beta.data)).toContain("Bob's task");
  });
});
