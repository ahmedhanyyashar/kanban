import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { KanbanBoard, type BoardTask } from "./kanban-board";

afterEach(cleanup);

const columns = [
  { id: "c1", title: "To do", isDone: false },
  { id: "c2", title: "Done", isDone: false },
];

const task = (id: string, columnId: string, title: string): BoardTask => ({
  id,
  columnId,
  position: 1000,
  title,
  description: null,
  priority: "high",
  dueDate: null,
  assignee: { id: "u1", name: "Ada Lovelace", image: null },
});

const tasks = [task("t1", "c1", "Write docs"), task("t2", "c2", "Ship it")];

function renderBoard(
  onTaskClick = vi.fn(),
  extra: {
    onMoveTask?: (taskId: string, columnId: string, position: number) => void;
    tasks?: typeof tasks;
    filtering?: boolean;
    totalTasks?: number;
  } = {},
) {
  const noop = vi.fn();
  const view = render(
    <KanbanBoard
      columns={columns}
      tasks={extra.tasks ?? tasks}
      {...(extra.filtering !== undefined && { filtering: extra.filtering })}
      {...(extra.totalTasks !== undefined && { totalTasks: extra.totalTasks })}
      onTaskClick={onTaskClick}
      onMoveTask={extra.onMoveTask ?? noop}
      onAddTask={noop}
      onAiGenerate={noop}
      onAddColumn={noop}
      onRenameColumn={noop}
      onDeleteColumn={noop}
      onToggleColumnDone={noop}
    />,
  );
  return { ...view, onTaskClick };
}

// Contrast needs real layout and colour, so the browser scan and the theme spec cover it.
describe("KanbanBoard accessibility", () => {
  it("has no axe violations", async () => {
    const { container } = renderBoard();
    const { violations } = await axe.run(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  it("opens the focused task with Enter", () => {
    const { onTaskClick } = renderBoard();
    fireEvent.keyDown(
      screen.getByRole("button", { name: /^(?!Move to).*Write docs/ }),
      {
        key: "Enter",
      },
    );
    expect(onTaskClick).toHaveBeenCalledOnce();
  });
});

describe("KanbanBoard empty states", () => {
  it("says an empty column has no tasks", () => {
    renderBoard(vi.fn(), { tasks: tasks.slice(0, 1) });
    expect(screen.getAllByText("No tasks yet.").length).toBeGreaterThan(0);
  });

  it("says a filter hides tasks rather than that there are none", () => {
    renderBoard(vi.fn(), { tasks: [], filtering: true, totalTasks: 2 });
    expect(
      screen.getAllByText("No tasks here match the filters.").length,
    ).toBeGreaterThan(0);
  });

  it("greets a board with no tasks at all", () => {
    renderBoard(vi.fn(), { tasks: [], totalTasks: 0 });
    expect(screen.getByText(/This board has no tasks yet/)).toBeTruthy();
  });
});

describe("KanbanBoard move to", () => {
  it("moves a card to the end of another column with a click and a choice", async () => {
    const onMoveTask = vi.fn();
    renderBoard(vi.fn(), { onMoveTask });
    fireEvent.click(
      screen.getByRole("button", {
        name: "Move to another column (Write docs)",
      }),
    );
    // the column the card is in is not offered
    expect(
      screen.queryByRole("menuitem", { name: "Move to To do" }),
    ).toBeNull();
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Move to Done" }),
    );
    expect(onMoveTask).toHaveBeenCalledWith("t1", "c2", expect.any(Number));
    expect(onMoveTask.mock.calls[0]?.[2]).toBeGreaterThan(1000);
  });
});
