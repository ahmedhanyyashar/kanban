/** The message of a thrown error, or `fallback` when there is none. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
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
