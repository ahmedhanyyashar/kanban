import { describe, expect, it } from "vitest";

import { inviteReply } from "./board.service";

describe("inviteReply", () => {
  it("carries only the typed address (lowercased) and the role", () => {
    expect(inviteReply("Bob@Example.com", "member")).toEqual({
      member: { email: "bob@example.com", role: "member" },
    });
  });

  it("has the same fields for every address", () => {
    expect(Object.keys(inviteReply("a@b.c", "member").member)).toEqual(
      Object.keys(inviteReply("x@y.z", "member").member),
    );
  });
});
