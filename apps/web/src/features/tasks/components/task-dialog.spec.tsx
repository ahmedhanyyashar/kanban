import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import axe from "axe-core";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TaskDialog } from "./task-dialog";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

afterEach(cleanup);

const columns = [
  { id: "c1", title: "To do" },
  { id: "c2", title: "Done" },
];
const members = [{ id: "u1", name: "Ada Lovelace" }];

const task = {
  id: "t1",
  title: "Write docs",
  description: null,
  priority: "high" as const,
  dueDate: "2026-03-04T00:00:00.000Z",
  columnId: "c2",
  assignee: { id: "u1" },
};

const subtasks = [
  { title: "Outline", description: "", priority: "high" as const },
  { title: "Proofread", description: "", priority: "low" as const },
];

function renderDialog(
  overrides: { task?: typeof task | null; defaultColumnId?: string } = {},
) {
  const props = {
    onOpenChange: vi.fn(),
    onSubmit: vi.fn().mockResolvedValue(undefined),
    onDelete: vi.fn(),
    onBreakdown: vi.fn().mockResolvedValue(subtasks),
    onAddSubtask: vi.fn().mockResolvedValue(undefined),
  };
  render(
    <TaskDialog
      open
      task={overrides.task ?? null}
      defaultColumnId={overrides.defaultColumnId ?? "c1"}
      columns={columns}
      members={members}
      breakingDown={false}
      {...props}
    />,
  );
  return props;
}

describe("TaskDialog", () => {
  it("adds the task to the last column when that column was chosen", async () => {
    const { onSubmit } = renderDialog({ defaultColumnId: "c2" });
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Ship it" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ columnId: "c2" });
  });

  it("will not save without a title, and says why", async () => {
    const { onSubmit } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Create task" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Title is required",
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("saves what was typed, leaves unset fields null, and closes", async () => {
    const { onSubmit, onOpenChange } = renderDialog();
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "  Ship it " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onSubmit).toHaveBeenCalledWith({
      title: "Ship it",
      description: null,
      priority: "medium",
      dueDate: null,
      assigneeId: null,
      columnId: "c1",
    });
  });

  it("stays open when saving fails", async () => {
    const { onSubmit, onOpenChange } = renderDialog();
    onSubmit.mockRejectedValueOnce(new Error("offline"));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Ship it" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("offline"));
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Title")).toHaveProperty("value", "Ship it");
  });

  it("offers delete and breakdown only when editing", () => {
    renderDialog();
    expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();
    cleanup();

    renderDialog({ task });
    expect(screen.getByRole("button", { name: /Delete/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /AI breakdown/ })).toBeTruthy();
    expect(screen.getByLabelText("Title")).toHaveProperty(
      "value",
      "Write docs",
    );
  });

  it("previews the breakdown and adds a subtask only when the person accepts it", async () => {
    const { onBreakdown, onAddSubtask, onOpenChange } = renderDialog({ task });
    fireEvent.click(screen.getByRole("button", { name: /AI breakdown/ }));
    expect(await screen.findByText("Outline")).toBeTruthy();
    expect(onBreakdown).toHaveBeenCalledWith("t1");
    expect(onAddSubtask).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: 'Add "Outline" to Done' }),
    );
    await waitFor(() => expect(screen.queryByText("Outline")).toBeNull());
    expect(onAddSubtask).toHaveBeenCalledWith(subtasks[0], "c2");
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /^Add to Done/ }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onAddSubtask).toHaveBeenLastCalledWith(subtasks[1], "c2");
  });

  it("does not save a subtask again when a later one fails", async () => {
    const { onAddSubtask, onOpenChange } = renderDialog({ task });
    onAddSubtask
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: /AI breakdown/ }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Add all to Done" }),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("offline"));
    expect(screen.queryByText("Outline")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^Add to Done/ }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    // the failed one is sent a second time, the saved one is not
    expect(onAddSubtask).toHaveBeenCalledTimes(3);
    expect(onAddSubtask).toHaveBeenLastCalledWith(subtasks[1], "c2");
  });

  it("adds nothing when the person leaves the preview, and keeps what was typed", async () => {
    const { onAddSubtask } = renderDialog({ task });
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Write more docs" },
    });
    fireEvent.click(screen.getByRole("button", { name: /AI breakdown/ }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Back to task" }),
    );

    expect(screen.queryByText("Outline")).toBeNull();
    expect(screen.getByLabelText("Title")).toHaveProperty(
      "value",
      "Write more docs",
    );
    expect(onAddSubtask).not.toHaveBeenCalled();
  });

  it("stays on the task to retry when the breakdown fails", async () => {
    const { onBreakdown, onOpenChange } = renderDialog({ task });
    onBreakdown.mockResolvedValue(null);
    fireEvent.click(screen.getByRole("button", { name: /AI breakdown/ }));
    await waitFor(() => expect(onBreakdown).toHaveBeenCalled());

    expect(screen.queryByRole("region")).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("asks before deleting, and only then deletes and closes", async () => {
    const { onDelete, onOpenChange } = renderDialog({ task });
    fireEvent.click(screen.getByRole("button", { name: /^Delete$/ }));

    const confirm = await screen.findByRole("alertdialog");
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(
      within(confirm).getByRole("button", { name: "Delete task" }),
    );
    expect(onDelete).toHaveBeenCalledWith("t1");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("does not delete when the confirmation is cancelled", async () => {
    const { onDelete } = renderDialog({ task });
    fireEvent.click(screen.getByRole("button", { name: /^Delete$/ }));
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("has no axe violations", async () => {
    renderDialog({ task });
    const { violations } = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
