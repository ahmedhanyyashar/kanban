import { readFileSync } from "node:fs";

import {
  test as base,
  type APIRequestContext,
  type BrowserContextOptions,
} from "@playwright/test";
import { z } from "zod";

const api = "http://localhost:3001";
const origin = "http://localhost:3100";

type Credentials = { email: string; password: string };

/** Makes an account through the API, so a test that is not about signing up does not repeat the form. */
export async function signUp(
  request: APIRequestContext,
  name: string,
): Promise<Credentials> {
  const credentials = {
    email: `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
    password: "Qv7-lantern-orbit-52",
  };
  const response = await request.post(`${api}/api/auth/sign-up/email`, {
    headers: { Origin: origin },
    data: { name, ...credentials },
  });
  if (!response.ok())
    throw new Error(
      `Could not create the test account: ${response.status()} (429 means too many sign-ups in a minute: wait and run again)`,
    );
  return credentials;
}

type StorageState = Exclude<
  BrowserContextOptions["storageState"],
  string | undefined
>;

/** Where the global setup stores the account it made and its signed-in session. */
export const accountFile = ".reports/playwright/account.json";

/**
 * One account for the whole run, made once through the API by the global setup: every test starts
 * signed in as that person, from the stored session. A test that signs out, ends the session or
 * needs an empty workspace uses `isolated` instead.
 */
export const test = base.extend<
  object,
  { account: Credentials & { state: StorageState } }
>({
  account: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, provide) => {
      await provide(
        z
          .custom<Credentials & { state: StorageState }>()
          .parse(JSON.parse(readFileSync(accountFile, "utf8"))),
      );
    },
    { scope: "worker" },
  ],
  storageState: async ({ account }, provide) => {
    await provide(account.state);
  },
});

/** A page whose browser is signed in as a person made for this test alone. */
export const isolated = base.extend({
  page: async ({ page, context }, provide) => {
    await signUp(context.request, "Test Person");
    await provide(page);
  },
});

export { expect } from "@playwright/test";
