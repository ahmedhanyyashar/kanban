import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BoardActions } from "./board-actions";

afterEach(cleanup);

const base = {
  others: [],
  onSummary: vi.fn(),
  onMembers: vi.fn(),
  onActivity: vi.fn(),
};

describe("BoardActions", () => {
  it("offers leaving the board when it is given a way to", () => {
    const onLeave = vi.fn();
    render(<BoardActions {...base} onLeave={onLeave} />);
    fireEvent.click(screen.getByRole("button", { name: /Leave board/ }));
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it("offers neither leaving nor deleting when it is given neither", () => {
    render(<BoardActions {...base} />);
    expect(screen.queryByRole("button", { name: /Leave board/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete board/ })).toBeNull();
  });
});
