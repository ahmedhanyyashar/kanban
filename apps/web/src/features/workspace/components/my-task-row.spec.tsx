import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import type { WorkspaceTask } from "@/features/workspace/lib/workspace";

import { MyTaskRow } from "./my-task-row";

afterEach(cleanup);

const task: WorkspaceTask = {
  id: "t1",
  boardId: "b1",
  columnId: "c1",
  position: 1000,
  title: "Write docs",
  description: null,
  priority: "high",
  dueDate: null,
  assignee: null,
  assigneeId: null,
  createdBy: "u1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  boardTitle: "Roadmap",
  boardColor: "#2f8159",
  status: "To do",
  done: false,
};

describe("MyTaskRow", () => {
  it("links to the task's card on its board, not just the board", () => {
    render(
      <MemoryRouter>
        <MyTaskRow task={task} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link").getAttribute("href")).toBe(
      "/board/b1?focus=t1",
    );
  });
});
