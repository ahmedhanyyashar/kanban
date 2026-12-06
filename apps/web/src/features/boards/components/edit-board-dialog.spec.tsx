import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EditBoardDialog } from "./edit-board-dialog";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

afterEach(cleanup);

const board = { title: "Roadmap", description: "Plans", color: "#2c9c8f" };

describe("EditBoardDialog", () => {
  it("starts with the board's own values and saves the changes", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    render(
      <EditBoardDialog
        open
        onOpenChange={onOpenChange}
        board={board}
        onSave={onSave}
      />,
    );
    const name = screen.getByLabelText<HTMLInputElement>("Board name");
    expect(name.value).toBe("Roadmap");
    expect(
      screen.getByRole<HTMLInputElement>("radio", { name: "Teal" }).checked,
    ).toBe(true);

    fireEvent.change(name, { target: { value: "Plan" } });
    fireEvent.click(screen.getByRole("radio", { name: "Slate" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        title: "Plan",
        description: "Plans",
        color: "#5f7da6",
      }),
    );
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("keeps what was typed and stays open when saving fails", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("No"));
    const onOpenChange = vi.fn();
    render(
      <EditBoardDialog
        open
        onOpenChange={onOpenChange}
        board={board}
        onSave={onSave}
      />,
    );
    fireEvent.change(screen.getByLabelText("Board name"), {
      target: { value: "Plan" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText<HTMLInputElement>("Board name").value).toBe(
      "Plan",
    );
  });
});
