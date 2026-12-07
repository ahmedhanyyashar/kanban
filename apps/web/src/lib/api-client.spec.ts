import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  ApiError,
  AI_REQUEST_TIMEOUT_MS,
  REQUEST_TIMEOUT_MS,
  SESSION_ENDED,
  MALFORMED_RESPONSE,
  api,
  unwrap,
  timeoutFor,
  withTimeout,
} from "./api-client";
import { authClient } from "./auth-client";

// the session store belongs to the auth library: here it is only asked to look again
vi.mock("./auth-client", () => ({
  authClient: { $store: { notify: vi.fn() } },
}));

const refused = (status: number, message: string) =>
  Promise.resolve({
    error: { error: { message } },
    response: { status },
  });

describe("a request the server refuses", () => {
  it("tells a person whose session ended to sign in, instead of repeating 'Unauthorized'", async () => {
    await expect(unwrap(refused(401, "Unauthorized"))).rejects.toThrow(
      SESSION_ENDED,
    );
  });

  it("keeps the server's own words for any other refusal", async () => {
    await expect(
      unwrap(refused(403, "Only the owner can do that")),
    ).rejects.toThrow("Only the owner can do that");
  });
});

describe("a failure carries what the caller needs to decide", () => {
  it("keeps the status of a refusal, and has none when the server was not reached", async () => {
    await expect(unwrap(refused(404, "Board not found"))).rejects.toMatchObject(
      {
        status: 404,
      },
    );
    await expect(
      unwrap(Promise.reject(new Error("offline"))),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof ApiError && error.status === undefined,
    );
  });
});

describe("any answer that says the session is over", () => {
  it("makes the session store look again, so the signed-in pages let go", async () => {
    const notify = vi.mocked(authClient.$store.notify);

    await api.GET("/boards", {
      fetch: () => Promise.resolve(new Response(null, { status: 401 })),
    });

    expect(notify).toHaveBeenCalledWith("$sessionSignal");
  });

  it("leaves the session alone for a refusal that is about something else", async () => {
    const notify = vi.mocked(authClient.$store.notify);
    notify.mockClear();

    await api.GET("/boards", {
      fetch: () => Promise.resolve(new Response(null, { status: 403 })),
    });

    expect(notify).not.toHaveBeenCalled();
  });
});

describe("a request that is never answered", () => {
  it("is cancelled when its time is up", () => {
    vi.useFakeTimers();
    try {
      const request = withTimeout(new Request("http://api.test/boards"), 20);
      vi.advanceTimersByTime(19);
      expect(request.signal.aborted).toBe(false);
      vi.advanceTimersByTime(1);
      expect(request.signal.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves no timer pending once the request is answered or has failed", async () => {
    vi.useFakeTimers();
    try {
      await api.GET("/boards", {
        fetch: () => Promise.resolve(new Response("{}", { status: 200 })),
      });
      expect(vi.getTimerCount()).toBe(0);
      await api
        .GET("/boards", { fetch: () => Promise.reject(new Error("offline")) })
        .catch(() => undefined);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("is given a time limit when it goes through the client", async () => {
    let aborts = false;
    await api.GET("/boards", {
      fetch: (request) => {
        aborts = request.signal instanceof AbortSignal;
        return Promise.resolve(new Response("{}", { status: 200 }));
      },
    });
    expect(aborts).toBe(true);
  });
});

describe("the time a request may take", () => {
  it("is longer for the AI calls, which wait on a model", () => {
    const at = (path: string) => new Request(`http://api.test${path}`);
    expect(timeoutFor(at("/boards/b1"))).toBe(REQUEST_TIMEOUT_MS);
    expect(timeoutFor(at("/boards/b1/ai/summary"))).toBe(AI_REQUEST_TIMEOUT_MS);
    expect(AI_REQUEST_TIMEOUT_MS).toBeGreaterThan(30_000);
  });
});

describe("unwrap against a schema", () => {
  const schema = z.object({ boards: z.array(z.object({ id: z.string() })) });
  const answered = (data: unknown) =>
    Promise.resolve({ data: { data }, response: { status: 200 } });

  it("returns an answer that has the expected shape", async () => {
    await expect(
      unwrap(answered({ boards: [{ id: "b1" }] }), schema),
    ).resolves.toEqual({ boards: [{ id: "b1" }] });
  });

  it("throws an error, not data, for an answer that does not", async () => {
    await expect(unwrap(answered({ boards: "none" }), schema)).rejects.toThrow(
      MALFORMED_RESPONSE,
    );
    await expect(unwrap(answered("<html>"), schema)).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});
