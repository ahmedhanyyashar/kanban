import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { Api, createBoard, idOf } from "./helpers";

// A task moved into a column that is deleted at the same moment: the move is refused (400) or the
// delete is, and a task never ends up in a column that is gone.

const api = new Api();
let board = "";
let columns: string[] = [];

beforeAll(async () => {
  await api.start();
  await api.signUp("mona");
  const made = await createBoard(api, "mona", "Race");
  board = made.id;
  columns = made.columnIds;
});

afterAll(() => api.stop());

async function newTask(title: string) {
  const made = await api.call("mona", "post", `/boards/${board}/tasks`, {
    columnId: columns[0],
    title,
  });
  expect(made.status).toBe(201);
  return z.object({ task: idOf }).parse(made.data).task.id;
}

async function newColumn(title: string) {
  const made = await api.call("mona", "post", `/boards/${board}/columns`, {
    title,
  });
  expect(made.status).toBe(201);
  return z.object({ column: idOf }).parse(made.data).column.id;
}

describe("moving a task into a column that is deleted", () => {
  it("is refused with 400 once the column is gone", async () => {
    const task = await newTask("after");
    const gone = await newColumn("Gone");
    const deleted = await api.call(
      "mona",
      "delete",
      `/boards/${board}/columns/${gone}`,
    );
    expect(deleted.status).toBeLessThan(300);
    const moved = await api.call(
      "mona",
      "patch",
      `/boards/${board}/tasks/${task}/move`,
      { columnId: gone, position: 0 },
    );
    expect(moved.status).toBe(400);
  });

  it("leaves the task in a column that exists when the two happen at once", async () => {
    for (let round = 0; round < 5; round++) {
      const task = await newTask(`race ${round}`);
      const target = await newColumn(`Race ${round}`);
      const [moved, deleted] = await Promise.all([
        api.call("mona", "patch", `/boards/${board}/tasks/${task}/move`, {
          columnId: target,
          position: 0,
        }),
        api.call("mona", "delete", `/boards/${board}/columns/${target}`),
      ]);
      // one of the two wins, and the other is refused with 400
      const movedFirst = moved.status === 200;
      expect(movedFirst ? deleted.status : moved.status).toBe(400);
      expect(movedFirst ? moved.status : deleted.status).toBeLessThan(300);

      const detail = await api.call("mona", "get", `/boards/${board}`);
      const data = z
        .object({
          columns: z.array(idOf),
          tasks: z.array(z.object({ id: z.string(), columnId: z.string() })),
        })
        .parse(detail.data);
      const found = data.tasks.find((t) => t.id === task);
      expect(data.columns.map((c) => c.id)).toContain(found?.columnId);
    }
  });
});
