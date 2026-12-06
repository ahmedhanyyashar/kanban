import { describe, expect, it } from "vitest";
import { mockDeep } from "vitest-mock-extended";

import type { PrismaService } from "@/lib/database/prisma.service.js";

import { ActivityService } from "../activity/activity.service.js";

import { BoardGateway } from "./board.gateway.js";
import { BoardService } from "./board.service.js";

describe("the board read", () => {
  it("orders members by join time, then by user id", async () => {
    const prisma = mockDeep<PrismaService>();
    const service = new BoardService(
      prisma,
      mockDeep<BoardGateway>(),
      mockDeep<ActivityService>(),
    );

    await expect(
      service.getBoard({ id: "b1", ownerId: "u1", role: "owner" }),
    ).rejects.toThrow();

    const query = prisma.board.findUnique.mock.calls[0]?.[0];
    expect(query).toMatchObject({
      include: {
        members: { orderBy: [{ joinedAt: "asc" }, { userId: "asc" }] },
      },
    });
  });
});
