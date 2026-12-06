import { act, cleanup, render, screen } from "@testing-library/react";
import {
  RouterProvider,
  createMemoryRouter,
  type RouteObject,
} from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { routeList } from "@/lib/routes";

import { Root, routeObjects } from "./router";

function Boom(): never {
  throw new Error("a page that cannot render");
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("a page that fails to render", () => {
  it("shows a message instead of a blank screen, and moving to another page clears it", async () => {
    vi.spyOn(console, "error").mockReturnValue();
    const router = createMemoryRouter(
      [
        {
          element: <Root />,
          children: [
            { path: "/boom", element: <Boom /> },
            { path: "/fine", element: <p>All good here</p> },
          ],
        },
      ],
      { initialEntries: ["/boom"] },
    );
    render(<RouterProvider router={router} />);

    expect(screen.getByText("Something went wrong")).toBeTruthy();

    await act(async () => {
      await router.navigate("/fine");
    });
    expect(screen.getByText("All good here")).toBeTruthy();
    expect(screen.queryByText("Something went wrong")).toBeNull();
  });
});

function routerPaths(routes: RouteObject[]): string[] {
  return routes.flatMap((r) => [
    ...(r.path && r.path !== "*" ? [r.path] : []),
    ...routerPaths(r.children ?? []),
  ]);
}

describe("the route list", () => {
  const listed = routeList.map((r) => r.path);

  it("names every route of the router, and the router has every listed route", () => {
    expect(routerPaths(routeObjects).sort()).toEqual([...listed].sort());
  });

  it("has no orphan: each page is a top-level page or sits under a listed page, and has no duplicate", () => {
    expect(new Set(listed).size).toBe(listed.length);
    for (const r of routeList) {
      if (r.parent !== null) expect(listed).toContain(r.parent);
      expect(r.parent).not.toBe(r.path);
      expect(r.label).not.toBe("");
    }
  });

  it("never lists a public page as a child of a signed-in page", () => {
    for (const r of routeList) {
      const parent = routeList.find((p) => p.path === r.parent);
      if (parent?.access === "signed-in") expect(r.access).toBe("signed-in");
    }
  });
});
