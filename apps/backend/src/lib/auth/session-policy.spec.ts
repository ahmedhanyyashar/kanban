import { describe, expect, it, vi } from "vitest";

import { makeRoomForSession } from "./session-policy";

function fakeStore(ids: string[]) {
  const deleteMany = vi.fn(() => Promise.resolve({ count: 0 }));
  const findMany = vi.fn(() => Promise.resolve(ids.map((id) => ({ id }))));
  return { store: { session: { deleteMany, findMany } }, deleteMany, findMany };
}

describe("makeRoomForSession", () => {
  it("ends expired sessions and the least recently used beyond the cap", async () => {
    const { store, deleteMany, findMany } = fakeStore(["a", "b", "c"]);
    await makeRoomForSession(store, "u1", 3);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { updatedAt: "desc" } }),
    );
    expect(deleteMany).toHaveBeenCalledTimes(2);
    expect(deleteMany).toHaveBeenLastCalledWith({
      where: { id: { in: ["c"] } },
    });
  });

  it("ends nothing more when there is room", async () => {
    const { store, deleteMany } = fakeStore(["a"]);
    await makeRoomForSession(store, "u1", 3);
    expect(deleteMany).toHaveBeenCalledTimes(1);
  });
});
