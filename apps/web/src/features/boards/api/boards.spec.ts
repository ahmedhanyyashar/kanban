import { afterEach, describe, expect, it, vi } from "vitest";

import type * as ApiClient from "@repo/api-client";

import { MALFORMED_RESPONSE } from "@/lib/api-client";

import {
  createBoard,
  deleteBoard,
  getActivities,
  getBoard,
  inviteMember,
  leaveBoard,
  listBoards,
  removeMember,
  transferBoard,
  updateBoard,
} from "./boards";
import { createColumn, deleteColumn, updateColumn } from "./columns";

vi.mock("@/lib/auth-client", () => ({
  authClient: { $store: { notify: vi.fn() } },
}));

// the client keeps the fetch it was made with: hand it one that reads the stub at call time
vi.mock("@repo/api-client", async (original) => {
  const actual = await original<typeof ApiClient>();
  return {
    ...actual,
    createApiClient: (options: Parameters<typeof actual.createApiClient>[0]) =>
      actual.createApiClient({
        ...options,
        fetch: (request) => globalThis.fetch(request),
      }),
  };
});

/** The server answers 200 with a body that is not what the contract says. */
function answerWith(data: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ data }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    ),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("board calls refuse an answer that is not the contract", () => {
  const calls: [string, () => Promise<unknown>][] = [
    ["listBoards", () => listBoards()],
    ["getBoard", () => getBoard("b1")],
    ["createBoard", () => createBoard({ title: "A" })],
    ["updateBoard", () => updateBoard("b1", {})],
    ["deleteBoard", () => deleteBoard("b1")],
    ["leaveBoard", () => leaveBoard("b1")],
    ["transferBoard", () => transferBoard("b1", "u1")],
    ["getActivities", () => getActivities("b1")],
    [
      "inviteMember",
      () => inviteMember("b1", { email: "a@b.c", role: "member" }),
    ],
    ["removeMember", () => removeMember("b1", "u1")],
    ["createColumn", () => createColumn("b1", { title: "A" })],
    ["updateColumn", () => updateColumn("b1", "c1", {})],
    ["deleteColumn", () => deleteColumn("b1", "c1")],
  ];

  it.each(calls)("%s", async (_name, call) => {
    answerWith({ unexpected: true });
    await expect(call()).rejects.toThrow(MALFORMED_RESPONSE);
  });

  it("still returns a well-formed confirmation", async () => {
    answerWith({ success: true });
    await expect(deleteBoard("b1")).resolves.toEqual({ success: true });
  });

  it("still returns a well-formed board", async () => {
    const board = { id: "b1", title: "A", color: "blue", ownerId: "u1" };
    answerWith({ board });
    await expect(createBoard({ title: "A" })).resolves.toEqual(board);
  });

  it("still returns a well-formed invite", async () => {
    const member = { email: "a@b.c", role: "member" };
    answerWith({ member });
    await expect(
      inviteMember("b1", { ...member, role: "member" }),
    ).resolves.toEqual(member);
  });
});
