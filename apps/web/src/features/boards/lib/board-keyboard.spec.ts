import { describe, expect, it } from "vitest";

import { adjacentColumn } from "./board-keyboard";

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
