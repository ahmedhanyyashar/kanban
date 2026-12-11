import { renderHook } from "@testing-library/react";
import {
  NuqsTestingAdapter,
  type OnUrlUpdateFunction,
} from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { HIGHLIGHT_MS, useTaskFocus } from "./use-task-focus";

const tasks = [{ id: "t1" }, { id: "t2" }];

const within = (search: string) => {
  const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
  return {
    onUrlUpdate,
    wrapper: ({ children }: { children: ReactNode }) => (
      <NuqsTestingAdapter
        searchParams={search}
        onUrlUpdate={onUrlUpdate}
        hasMemory
      >
        {children}
      </NuqsTestingAdapter>
    ),
  };
};

describe("a link to a card on the board", () => {
  it("marks the card, then takes the param out of the address without a history entry", async () => {
    const { wrapper, onUrlUpdate } = within("?focus=t2");
    const { result } = renderHook(() => useTaskFocus(tasks), { wrapper });
    expect(result.current).toBe("t2");
    await vi.waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)?.[0].queryString).toBe(""),
    );
    expect(onUrlUpdate.mock.calls.at(-1)?.[0].options.history).toBe("replace");
  });

  it("stops marking the card after a moment", async () => {
    const { wrapper } = within("?focus=t1");
    const { result } = renderHook(() => useTaskFocus(tasks), { wrapper });
    expect(result.current).toBe("t1");
    await vi.waitFor(() => expect(result.current).toBeNull(), {
      timeout: HIGHLIGHT_MS + 800,
    });
  });

  it("waits for the tasks, and ignores a task that is not on the board", async () => {
    const loading = (): { id: string }[] | undefined => undefined;
    const { wrapper, onUrlUpdate } = within("?focus=gone");
    const { result, rerender } = renderHook(
      ({ list }: { list: { id: string }[] | undefined }) => useTaskFocus(list),
      {
        wrapper,
        initialProps: { list: loading() },
      },
    );
    expect(onUrlUpdate).not.toHaveBeenCalled();
    rerender({ list: tasks });
    expect(result.current).toBeNull();
    await vi.waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)?.[0].queryString).toBe(""),
    );
  });

  it("does nothing without the param", () => {
    const { wrapper, onUrlUpdate } = within("");
    const { result } = renderHook(() => useTaskFocus(tasks), { wrapper });
    expect(result.current).toBeNull();
    expect(onUrlUpdate).not.toHaveBeenCalled();
  });
});
