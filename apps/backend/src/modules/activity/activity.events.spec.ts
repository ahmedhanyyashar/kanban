import { describe, expect, it } from "vitest";

import { describeActivity } from "./activity.events.js";

describe("describeActivity", () => {
  it("words a moved task with its column and ids", () => {
    expect(
      describeActivity("Ana", {
        action: "task.moved",
        taskId: "t1",
        title: "Write docs",
        columnId: "c1",
        columnTitle: "Done",
      }),
    ).toEqual({
      action: "task.moved",
      message: 'Ana moved "Write docs" to Done',
      metadata: { taskId: "t1", columnId: "c1" },
    });
  });

  it("words a role change and a member leaving", () => {
    expect(
      describeActivity("Ana", {
        action: "member.role_updated",
        memberId: "u2",
        memberName: "Bo",
        role: "admin",
      }).message,
    ).toBe("Ana changed Bo's role to admin");
    expect(
      describeActivity("Bo", { action: "member.left", memberId: "u2" }).message,
    ).toBe("Bo left the board");
  });
});
