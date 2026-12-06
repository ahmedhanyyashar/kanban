import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { chromium } from "@playwright/test";

import { accountFile, signUp } from "./fixtures";

/** Signs one person up through the API and stores the signed-in session for every signed-in spec. */
export default async function globalSetup() {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const credentials = await signUp(context.request, "Test Person");
  const state = await context.storageState();
  await browser.close();
  mkdirSync(dirname(accountFile), { recursive: true });
  writeFileSync(accountFile, JSON.stringify({ ...credentials, state }));
}
