// Takes the screenshots in docs/images and the preview card image, and records a short demo video, with Playwright.
// Run once, against the stack of the browser tests: the API on 3001 and the web app built with
// `pnpm --filter web build:e2e` on 3100 (`vite preview`), with a database up. It signs up its own account.
//
//   node scripts/showcase.mjs
import { mkdirSync, renameSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(
  new URL("../apps/web/package.json", import.meta.url),
);
const { chromium } = require("@playwright/test");

const api = "http://localhost:3001";
const web = "http://localhost:3100";
const headers = { Origin: web };
const out = fileURLToPath(new URL("../docs/images/", import.meta.url));
const publicDir = fileURLToPath(
  new URL("../apps/web/public/", import.meta.url),
);
mkdirSync(out, { recursive: true });
mkdirSync(publicDir, { recursive: true });

const day = (offset) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function json(response) {
  if (!response.ok())
    throw new Error(`${response.url()} answered ${response.status()}`);
  return (await response.json()).data;
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: out, size: { width: 960, height: 600 } },
});
const page = await context.newPage();
const request = context.request;

// an account, a board with a few tasks
const signUp = await request.post(`${api}/api/auth/sign-up/email`, {
  headers,
  data: {
    name: "Alex Rivera",
    email: `showcase-${Date.now()}@example.com`,
    password: "Qv7-lantern-orbit-52",
  },
});
if (!signUp.ok()) throw new Error(`sign-up answered ${signUp.status()}`);
const userId = (await signUp.json()).user.id;

const created = await json(
  await request.post(`${api}/boards`, {
    headers,
    data: { title: "Product launch" },
  }),
);
const boardId = created.board.id;
const detail = await json(
  await request.get(`${api}/boards/${boardId}`, { headers }),
);
const columns = detail.columns;

const tasks = [
  [0, "Write the launch announcement", "high", 2, userId],
  [0, "Record the product tour", "medium", 5, null],
  [0, "Review pricing page copy", "low", 9, userId],
  [1, "Set up analytics events", "urgent", 1, userId],
  [1, "Fix the invite email layout", "medium", 3, null],
  [2, "Ship the onboarding checklist", "high", -1, userId],
  [2, "Publish the changelog", "low", -3, null],
];
let firstTaskId = "";
for (const [column, title, priority, due, assigneeId] of tasks) {
  const task = await json(
    await request.post(`${api}/boards/${boardId}/tasks`, {
      headers,
      data: {
        columnId: columns[column].id,
        title,
        priority,
        dueDate: day(due),
        assigneeId,
        description: "A few lines of context for the team.",
      },
    }),
  );
  if (!firstTaskId) firstTaskId = task.task.id;
}

const shot = async (name, options = {}) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}${name}.png`, ...options });
};

// the landing page, and the card that previews the link
await page.goto(web);
await page.waitForLoadState("networkidle");
await shot("landing");
await page.screenshot({
  path: `${publicDir}og.png`,
  clip: { x: 120, y: 135, width: 1200, height: 630 },
});

await page.goto(`${web}/dashboard`);
await page.waitForLoadState("networkidle");
await shot("dashboard");

await page.goto(`${web}/board/${boardId}`);
await page.getByText("Write the launch announcement").waitFor();
await shot("board");

await page.goto(`${web}/board/${boardId}?task=${firstTaskId}`);
await page.getByLabel("Title").waitFor();
await shot("task");

await page.goto(`${web}/my-tasks`);
await page.waitForLoadState("networkidle");
await shot("my-tasks");

await page.goto(`${web}/calendar`);
await page.waitForLoadState("networkidle");
await shot("calendar");

// the board in the dark theme
await page.goto(`${web}/board/${boardId}`);
await page.getByText("Write the launch announcement").waitFor();
await page.emulateMedia({ colorScheme: "dark" });
await page.evaluate(() => document.documentElement.classList.add("dark"));
await shot("board-dark");
await page.evaluate(() => document.documentElement.classList.remove("dark"));
await page.emulateMedia({ colorScheme: "light" });

// the board on a phone
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${web}/board/${boardId}`);
await page.getByText("Write the launch announcement").waitFor();
await shot("board-mobile");

const video = page.video();
await context.close();
await browser.close();
if (video) renameSync(await video.path(), `${out}demo.webm`);
