import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ColumnMenu } from "./column-menu";

afterEach(cleanup);

function open(taskCount: number, isDone = false, onToggleDone = vi.fn()) {
  render(
    <ColumnMenu
      title="To do"
      taskCount={taskCount}
      isDone={isDone}
      onAiGenerate={vi.fn()}
      onRename={vi.fn()}
      onToggleDone={onToggleDone}
      onDelete={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Column actions" }));
}

describe("ColumnMenu", () => {
  it("offers deleting an empty column", async () => {
    open(0);
    const item = await screen.findByRole("menuitem", { name: /Delete column/ });
    expect(item.getAttribute("aria-disabled")).not.toBe("true");
  });

  it("will not delete a column that still has tasks, and says why", async () => {
    open(2);
    const item = await screen.findByRole("menuitem", { name: /Delete column/ });
    expect(item.getAttribute("aria-disabled")).toBe("true");
    expect(item.textContent).toContain("Empty it first");
  });

  it("marks a column's tasks as done", async () => {
    const onToggleDone = vi.fn();
    open(1, false, onToggleDone);
    const item = await screen.findByRole("menuitemcheckbox", {
      name: "Tasks here are done",
    });
    expect(item.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(item);
    expect(onToggleDone).toHaveBeenCalledWith(true, expect.anything());
  });

  it("shows a done column as checked and clears it", async () => {
    const onToggleDone = vi.fn();
    open(1, true, onToggleDone);
    const item = await screen.findByRole("menuitemcheckbox", {
      name: "Tasks here are done",
    });
    expect(item.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(item);
    expect(onToggleDone).toHaveBeenCalledWith(false, expect.anything());
  });
});
