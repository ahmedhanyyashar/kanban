import { describe, expect, it, vi } from "vitest";

const delegate = vi.hoisted(() => vi.fn());
vi.mock("@dnd-kit/sortable", () => ({ sortableKeyboardCoordinates: delegate }));

import { adjacentColumn, boardKeyboardCoordinates } from "./board-keyboard";

describe("adjacentColumn", () => {
  const ids = ["a", "b", "c"];
  it("steps one column", () => {
    expect(adjacentColumn(ids, "a", "right")).toBe("b");
    expect(adjacentColumn(ids, "c", "left")).toBe("b");
  });
  it("stays at either end and for an unknown column", () => {
    expect(adjacentColumn(ids, "c", "right")).toBe("c");
    expect(adjacentColumn(ids, "a", "left")).toBe("a");
    expect(adjacentColumn(ids, "x", "right")).toBe("x");
  });
});

describe("boardKeyboardCoordinates", () => {
  const columns = ["a", "b", "c"];
  const rects = new Map(
    columns.map((id, i) => [id, { left: i * 100, top: 5 }] as const),
  );
  const owner: Record<string, string> = { t1: "a", t2: "c" };
  const get = boardKeyboardCoordinates(columns, (id) => owner[id]);

  const press = (
    code: string,
    context: { active?: string; over?: string; empty?: boolean } = {},
  ) => {
    const event = new KeyboardEvent("keydown", { code, cancelable: true });
    const args = {
      context: {
        active: context.active === undefined ? null : { id: context.active },
        over: context.over === undefined ? null : { id: context.over },
        droppableRects: context.empty ? new Map() : rects,
      },
    };
    const result: unknown = Reflect.apply(get, undefined, [event, args]);
    return { event, result };
  };

  it("moves right to the next column from a task", () => {
    const { event, result } = press("ArrowRight", { active: "t1" });
    expect(result).toEqual({ x: 100, y: 5 });
    expect(event.defaultPrevented).toBe(true);
  });

  it("uses the column under the pointer over the active task", () => {
    expect(press("ArrowLeft", { active: "t2", over: "c" }).result).toEqual({
      x: 100,
      y: 5,
    });
  });

  it("stays in the first column going left and the last going right", () => {
    expect(press("ArrowLeft", { active: "t1" }).result).toBeUndefined();
    expect(press("ArrowRight", { active: "t2" }).result).toBeUndefined();
  });

  it("returns nothing for an empty column without a rect", () => {
    expect(
      press("ArrowRight", { active: "t1", empty: true }).result,
    ).toBeUndefined();
  });

  it("moves from an empty column itself", () => {
    expect(press("ArrowRight", { active: "t1", over: "b" }).result).toEqual({
      x: 200,
      y: 5,
    });
  });

  it("returns nothing without an active item or a known column", () => {
    expect(press("ArrowRight").result).toBeUndefined();
    expect(press("ArrowRight", { active: "zzz" }).result).toBeUndefined();
  });

  it.each(["ArrowUp", "ArrowDown"])("delegates %s to the library", (code) => {
    const sentinel = { x: 1, y: 2 };
    delegate.mockReturnValueOnce(sentinel);
    const { result, event } = press(code, { active: "t1" });
    expect(result).toBe(sentinel);
    expect(delegate).toHaveBeenLastCalledWith(event, expect.anything());
  });
});
