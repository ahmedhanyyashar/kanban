import type { AuthService } from "@thallesp/nestjs-better-auth";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mock, mockDeep } from "vitest-mock-extended";

import type { PrismaService } from "@/lib/database/prisma.service";

import { BoardGateway, MAX_ROOMS_PER_SOCKET } from "./board.gateway.js";

type Server = Parameters<BoardGateway["afterInit"]>[0];
type Remote = Awaited<ReturnType<Server["fetchSockets"]>>[number];
type Session = Awaited<ReturnType<AuthService["api"]["getSession"]>>;

const now = new Date();
const session: Session = {
  session: {
    id: "s1",
    createdAt: now,
    updatedAt: now,
    userId: "u1",
    expiresAt: now,
    token: "t",
  },
  user: {
    id: "u1",
    createdAt: now,
    updatedAt: now,
    email: "a@example.com",
    emailVerified: true,
    name: "A",
  },
};

/** A gateway with one connected socket per name; the session checks answer in that order. */
function connect(answers: ("alive" | "ended" | "fails")[]) {
  const auth = mockDeep<AuthService>();
  for (const answer of answers)
    if (answer === "fails")
      auth.api.getSession.mockRejectedValueOnce(
        new Error("database unreachable"),
      );
    else
      auth.api.getSession.mockResolvedValueOnce(
        answer === "alive" ? session : null,
      );

  const disconnects = answers.map(() => vi.fn());
  const server = mock<Server>();
  server.fetchSockets.mockResolvedValue(
    disconnects.map((disconnect) =>
      mock<Remote>({ handshake: { headers: {} }, disconnect }),
    ),
  );

  const gateway = new BoardGateway(mockDeep<PrismaService>(), auth);
  gateway.afterInit(server);
  return { gateway, disconnects };
}

let gateway: BoardGateway | undefined;
afterEach(() => gateway?.onModuleDestroy());

describe("a connected person whose session has ended", () => {
  it("is disconnected, and a person whose session holds is not", async () => {
    const connected = connect(["alive", "ended"]);
    gateway = connected.gateway;

    await gateway.dropEndedSessions();

    expect(connected.disconnects[0]).not.toHaveBeenCalled();
    expect(connected.disconnects[1]).toHaveBeenCalledWith(true);
  });

  it("is kept when the check itself fails, because that says nothing about the session", async () => {
    const connected = connect(["fails"]);
    gateway = connected.gateway;

    await gateway.dropEndedSessions();

    expect(connected.disconnects[0]).not.toHaveBeenCalled();
  });
});

describe("boards open at once", () => {
  const boardId = "7f9c2b1e-5d3a-4c1e-9b7a-2f6d8e4a1c30";
  type Client = Parameters<BoardGateway["joinBoard"]>[0];

  async function join(open: number) {
    const prisma = mockDeep<PrismaService>();
    const board = {
      id: "b",
      title: "B",
      description: null,
      color: "#000000",
      ownerId: "u1",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    prisma.board.findFirst.mockResolvedValue(board);
    const gateway = new BoardGateway(prisma, mockDeep<AuthService>());
    const client = mock<Client>({ data: { userId: "u1", userName: "A" } });
    Object.assign(client, {
      rooms: new Set(Array.from({ length: open }, (_, i) => `r${i}`)),
    });
    const ack = vi.fn();
    await gateway.joinBoard(client, boardId, ack);
    return ack;
  }

  it("refuses a join past the cap", async () => {
    expect(await join(MAX_ROOMS_PER_SOCKET + 1)).toHaveBeenCalledWith({
      ok: false,
      error: "Too many boards open",
    });
  });

  it("does not refuse a join below it for the cap", async () => {
    expect(await join(1)).not.toHaveBeenCalledWith({
      ok: false,
      error: "Too many boards open",
    });
  });
});
