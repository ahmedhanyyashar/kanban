import { describe, expect, it } from "vitest";

import { ApiError, unwrap } from "./api-client";
import {
  columnResponseSchema,
  generateTasksSchema,
  subtasksSchema,
  summarySchema,
  taskResponseSchema,
} from "./api-schemas";

const answered = (data: unknown) =>
  Promise.resolve({ data: { data }, response: { status: 200 } });

const task = {
  id: "t1",
  title: "Write",
  position: 1,
  priority: "high",
  columnId: "c1",
  boardId: "b1",
};
const column = {
  id: "c1",
  title: "To do",
  position: 0,
  isDone: false,
  boardId: "b1",
};
const suggestion = { title: "Step", description: "", priority: "low" };
const summary = {
  headline: "On track",
  completed: [],
  inProgress: ["a"],
  risks: [],
  recommendations: [],
};

const cases = [
  ["task", taskResponseSchema, { task }, { task: { ...task, id: 1 } }],
  [
    "column",
    columnResponseSchema,
    { column },
    { column: { ...column, isDone: "no" } },
  ],
  [
    "generated tasks (drafts)",
    generateTasksSchema,
    { persisted: false, tasks: [suggestion] },
    { persisted: false, tasks: [task] },
  ],
  [
    "generated tasks (saved)",
    generateTasksSchema,
    { persisted: true, tasks: [task] },
    { persisted: true, tasks: [suggestion] },
  ],
  [
    "subtasks",
    subtasksSchema,
    { subtasks: [suggestion] },
    { subtasks: "none" },
  ],
  ["summary", summarySchema, { summary }, { summary: { headline: "x" } }],
] as const;

describe.each(cases)("the %s answer", (_name, schema, valid, malformed) => {
  it("parses a valid answer", async () => {
    await expect(unwrap(answered(valid), schema)).resolves.toEqual(valid);
  });

  it("becomes an ApiError when malformed", async () => {
    await expect(unwrap(answered(malformed), schema)).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});
