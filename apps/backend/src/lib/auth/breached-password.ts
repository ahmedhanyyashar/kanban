import { createHash } from "node:crypto";

import { APIError } from "better-auth/api";
import { z } from "zod";

export type RangeFetcher = (url: string) => Promise<{
  ok: boolean;
  text: () => Promise<string>;
}>;

const RANGE_URL = "https://api.pwnedpasswords.com/range/";

const defaultFetcher: RangeFetcher = (url) =>
  fetch(url, {
    headers: { "Add-Padding": "true" },
    signal: AbortSignal.timeout(3000),
  });

/**
 * Whether a password is in the public breach list. Only the first five characters of its SHA-1 hash
 * leave the server (the service's range API). When the service cannot be reached or answers badly the
 * password is let through: a down third party must not stop people from signing up.
 */
export async function isBreachedPassword(
  password: string,
  fetcher: RangeFetcher = defaultFetcher,
): Promise<boolean> {
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  try {
    const response = await fetcher(RANGE_URL + prefix);
    if (!response.ok) return false;
    for (const line of (await response.text()).split(/\r?\n/)) {
      const [candidate, count] = line.split(":");
      if (candidate?.trim().toUpperCase() === suffix && Number(count) > 0)
        return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** The sign-in library paths that set a password. */
export const PASSWORD_PATHS = ["/sign-up/email", "/change-password"];

/** Throws the refusal when a password set on one of those paths is in the breach list. */
export async function assertNotBreached(
  path: string | undefined,
  body: unknown,
  check: (password: string) => Promise<boolean> = isBreachedPassword,
): Promise<void> {
  if (!path || !PASSWORD_PATHS.includes(path)) return;
  const parsed = z
    .object({
      password: z.string().optional(),
      newPassword: z.string().optional(),
    })
    .safeParse(body);
  const password = parsed.success
    ? (parsed.data.password ?? parsed.data.newPassword)
    : undefined;
  if (typeof password !== "string") return;
  if (await check(password))
    throw new APIError("BAD_REQUEST", {
      message:
        "That password appears in a public list of leaked passwords. Choose a different one.",
    });
}
