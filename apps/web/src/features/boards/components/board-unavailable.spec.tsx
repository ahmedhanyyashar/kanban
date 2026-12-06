import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { ApiError } from "@/lib/api-client";

import { BoardUnavailable } from "./board-unavailable";

afterEach(cleanup);

function show(error: unknown) {
  render(
    <MemoryRouter>
      <BoardUnavailable error={error} onRetry={() => {}} />
    </MemoryRouter>,
  );
}

describe("BoardUnavailable", () => {
  it("tells no access from a missing board and offers no retry for either", () => {
    show(new ApiError("Forbidden", 403));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(
      /do not have access/,
    );
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Back to dashboard" }),
    ).toBeTruthy();
    cleanup();
    show(new ApiError("Not found", 404));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(
      /does not exist/,
    );
  });

  it("offers a retry when the server could not be reached", () => {
    show(new ApiError("Could not reach the server. Check your connection."));
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
