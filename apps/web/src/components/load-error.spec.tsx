import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LoadError } from "./load-error";

afterEach(cleanup);

describe("LoadError", () => {
  it("names what failed, says why and retries", () => {
    const onRetry = vi.fn();
    render(
      <LoadError
        what="your boards"
        error={new Error("Network down")}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "Could not load your boards",
    );
    expect(screen.getByText("Network down")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("falls back to a plain reason", () => {
    render(<LoadError what="people" onRetry={() => {}} />);
    expect(screen.getByText(/Check your connection/)).toBeTruthy();
  });
});
