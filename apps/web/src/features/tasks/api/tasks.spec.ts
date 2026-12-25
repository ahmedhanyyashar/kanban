import { afterEach, describe, expect, it, vi } from "vitest";

import type * as ApiClient from "@repo/api-client";

import { MALFORMED_RESPONSE } from "@/lib/api-client";

import { createTask, deleteTask, moveTask, updateTask } from "./tasks";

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

describe("task calls refuse an answer that is not the contract", () => {
  const calls: [string, () => Promise<unknown>][] = [
    [
      "createTask",
      () => createTask("b1", { title: "A", columnId: "c1", priority: "low" }),
    ],
    ["updateTask", () => updateTask("b1", "t1", {})],
    ["moveTask", () => moveTask("b1", "t1", { columnId: "c1", position: 0 })],
    ["deleteTask", () => deleteTask("b1", "t1")],
  ];

  it.each(calls)("%s", async (_name, call) => {
    answerWith({ unexpected: true });
    await expect(call()).rejects.toThrow(MALFORMED_RESPONSE);
  });

  it("still returns a well-formed confirmation", async () => {
    answerWith({ success: true });
    await expect(deleteTask("b1", "t1")).resolves.toEqual({ success: true });
  });
});
