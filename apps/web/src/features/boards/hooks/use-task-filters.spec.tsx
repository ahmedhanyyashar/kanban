import { act, renderHook } from "@testing-library/react";
import {
  NuqsTestingAdapter,
  type OnUrlUpdateFunction,
} from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { useTaskFilters } from "./use-task-filters";

const within = (
  search: string,
  onUrlUpdate = vi.fn<OnUrlUpdateFunction>(),
) => ({
  onUrlUpdate,
  wrapper: ({ children }: { children: ReactNode }) => (
    <NuqsTestingAdapter searchParams={search} onUrlUpdate={onUrlUpdate}>
      {children}
    </NuqsTestingAdapter>
  ),
});

describe("the board's filters in the address", () => {
  it("reads them from the address", () => {
    const { wrapper } = within("?q=bug&priority=high&assignee=u1");
    const { result } = renderHook(() => useTaskFilters(), { wrapper });
    expect(result.current.filters).toEqual({
      q: "bug",
      priority: "high",
      assigneeId: "u1",
    });
  });

  it("holds none when the address has none, and ignores a priority that does not exist", () => {
    const { wrapper } = within("?priority=urgent-ish");
    const { result } = renderHook(() => useTaskFilters(), { wrapper });
    expect(result.current.filters).toEqual({
      q: "",
      priority: null,
      assigneeId: null,
    });
  });

  it("writes a typed search to the address, and removes it when cleared", async () => {
    const { wrapper, onUrlUpdate } = within("");
    const { result } = renderHook(() => useTaskFilters(), { wrapper });
    act(() => result.current.changeFilters({ q: "bug" }));
    await vi.waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)?.[0].queryString).toBe("?q=bug"),
    );
    act(() => result.current.changeFilters({ q: "" }));
    await vi.waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)?.[0].queryString).toBe(""),
    );
  });
});
