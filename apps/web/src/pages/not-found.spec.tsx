import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { NotFoundPage } from "./not-found";

afterEach(cleanup);

describe("the not-found page", () => {
  it("says the page is missing and links back to the home page", () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("heading", { name: "Page not found" }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Back to the home page" })
        .getAttribute("href"),
    ).toBe("/");
  });
});
