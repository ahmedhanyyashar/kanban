import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { Api, createBoard, idOf } from "./helpers";

// A task added to the last column (Done) is in that column, in the answer and when the board is read.

const api = new Api();
let board = "";
let columns: string[] = [];

beforeAll(async () => {
  await api.start();
  await api.signUp("lena");
  const made = await createBoard(api, "lena", "Last column");
  board = made.id;
  columns = made.columnIds;
});

afterAll(() => api.stop());

describe("a task added to the last column", () => {
  it("is in the last column", async () => {
    const last = columns.at(-1);
    expect(columns.length).toBeGreaterThan(1);
    const made = await api.call("lena", "post", `/boards/${board}/tasks`, {
      columnId: last,
      title: "Ship it",
    });
    expect(made.status).toBe(201);
    const created = z
      .object({ task: z.object({ id: z.string(), columnId: z.string() }) })
      .parse(made.data).task;
    expect(created.columnId).toBe(last);

    const detail = await api.call("lena", "get", `/boards/${board}`);
    const tasks = z
      .object({
        tasks: z.array(z.object({ id: idOf.shape.id, columnId: z.string() })),
      })
      .parse(detail.data).tasks;
    expect(tasks.find((t) => t.id === created.id)?.columnId).toBe(last);
  });
});
