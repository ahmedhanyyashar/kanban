import { describe, expect, it } from "vitest";

import { keyed } from "./keyed";

describe("keyed", () => {
  it("keys equal texts apart and keeps a key when an earlier different item goes", () => {
    const first = keyed(["a", "b", "a"], (s) => s).map((k) => k.key);
    expect(new Set(first).size).toBe(3);
    const after = keyed(["b", "a"], (s) => s).map((k) => k.key);
    expect(after).toEqual([first[1], first[0]]);
  });
});
