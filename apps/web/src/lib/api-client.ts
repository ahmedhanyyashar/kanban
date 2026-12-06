import { createApiClient } from "@repo/api-client";

import { env } from "@/env";
import { authClient } from "@/lib/auth-client";

export const api = createApiClient({
  baseUrl: env.VITE_API_URL,
  credentials: "include",
});

/** A request that has not been answered by then is given up, so a screen is not left waiting. */
export const REQUEST_TIMEOUT_MS = 15_000;

/** A model call may itself take 30 seconds on the server, so these get longer. */
export const AI_REQUEST_TIMEOUT_MS = 45_000;

/** How long a request may take: AI calls have their own, longer limit. */
export function timeoutFor(request: Request): number {
  return new URL(request.url).pathname.includes("/ai/")
    ? AI_REQUEST_TIMEOUT_MS
    : REQUEST_TIMEOUT_MS;
}

const releases = new WeakMap<Request, () => void>();

/** The same request, cancelled when `ms` pass (or when the caller cancels it, whichever comes first). */
export function withTimeout(request: Request, ms: number): Request {
  // a plain timer (not AbortSignal.timeout) so a test can move the clock
  const timer = new AbortController();
  const id = setTimeout(
    () =>
      timer.abort(new DOMException("The request timed out", "TimeoutError")),
    ms,
  );
  const cancel = () => timer.abort(request.signal.reason);
  request.signal.addEventListener("abort", cancel);
  const limited = new Request(request, {
    signal: AbortSignal.any([request.signal, timer.signal]),
  });
  // once the request has settled the timer and the listener have nothing left to do
  releases.set(limited, () => {
    clearTimeout(id);
    request.signal.removeEventListener("abort", cancel);
  });
  return limited;
}

/** Stops the time limit of a request that has settled, answered or failed. */
function settle(request: Request): void {
  releases.get(request)?.();
  releases.delete(request);
}

/** What a person is told when the server no longer knows their session. */
export const SESSION_ENDED = "Your session has ended. Sign in again.";

// A refusal for a missing or ended session means the session is over, wherever it ended (another
// device, expiry, a revoke): ask the session store to look again, and the layout around signed-in
// pages sends the person to sign in. One place, so no screen has to know.
api.use({
  onRequest({ request }) {
    return withTimeout(request, timeoutFor(request));
  },
  onResponse({ request, response }) {
    settle(request);
    if (response.status === 401) authClient.$store.notify("$sessionSignal");
  },
  onError({ request }) {
    settle(request);
  },
});

/** A failed call: the message to show a person, and the HTTP status when the server answered at all. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** The API's `{ error: { message } }` message (a list of them joined), or `fallback`. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (typeof error !== "object" || error === null || !("error" in error))
    return fallback;
  const { error: body } = error;
  if (typeof body !== "object" || body === null || !("message" in body))
    return fallback;
  const { message } = body;
  if (typeof message === "string" && message) return message;
  if (Array.isArray(message) && message.every((m) => typeof m === "string"))
    return message.join(". ");
  return fallback;
}

type ApiResult<Data> = {
  data?: { data: Data };
  error?: unknown;
  response?: { status: number };
};

/**
 * The `data` of a successful answer, or a thrown Error whose message is the API's own, so what
 * the caller shows a person (a toast) reads well. A network failure is told apart from a refusal.
 */
export async function unwrap<Data>(
  request: Promise<ApiResult<Data>>,
): Promise<Data> {
  let result: ApiResult<Data>;
  try {
    result = await request;
  } catch {
    throw new ApiError("Could not reach the server. Check your connection.");
  }
  if (result.data === undefined) {
    const status = result.response?.status;
    if (status === 401) throw new ApiError(SESSION_ENDED, status);
    throw new ApiError(
      apiErrorMessage(result.error, "Something went wrong. Try again."),
      status,
    );
  }
  return result.data.data;
}
