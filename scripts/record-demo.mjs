// Records the README demo: three scenes of about ten seconds each at a human pace, with Playwright.
//   1. sign in with the "Try the demo" button
//   2. create a task and drag it to another column
//   3. an AI action (the model's answer is replaced in the browser, as in the browser tests) and a live update
// Run against the stack of the browser tests: the API on 3001 and the web app built with
// `pnpm --filter web build:e2e` on 3100 (`vite preview`), with a database up. The e2e build has the demo account
// (VITE_DEMO_EMAIL in apps/web/.env.e2e); the script makes the account and its board through the API first.
//
//   node scripts/record-demo.mjs [output.webm]
//
// Then make the MP4, GIF and poster: node <tools>/src/tools.js video <output.webm> --gif-width 800 --fps 10 --at 3 --out docs/images --name demo
import { mkdirSync, renameSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const require = createRequire(
  new URL("../apps/web/package.json", import.meta.url),
);
const { chromium } = require("@playwright/test");

const api = process.env.DEMO_API ?? "http://localhost:3001";
const web = process.env.DEMO_WEB ?? "http://localhost:3100";
const headers = { Origin: web };
const demo = {
  email: "demo-e2e@example.com",
  password: "Qv7-lantern-orbit-52",
};
const size = { width: 1280, height: 720 };
const target = resolve(
  process.argv[2] ?? join(tmpdir(), "flowboard-demo.webm"),
);
const workDir = join(tmpdir(), `flowboard-rec-${Date.now()}`);
mkdirSync(workDir, { recursive: true });

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const day = (offset) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
async function json(response) {
  if (!response.ok())
    throw new Error(`${response.url()} answered ${response.status()}`);
  return (await response.json()).data;
}

const browser = await chromium.launch();

// the data, made before the recording starts: the demo account, its board and a few tasks
const setup = await browser.newContext();
await setup.request.post(`${api}/api/auth/sign-up/email`, {
  headers,
  data: { name: "Alex Rivera", ...demo },
}); // answers an error when the account exists: fine
const signedIn = await setup.request.post(`${api}/api/auth/sign-in/email`, {
  headers,
  data: demo,
});
if (!signedIn.ok()) throw new Error(`sign-in answered ${signedIn.status()}`);
const created = await json(
  await setup.request.post(`${api}/boards`, {
    headers,
    data: { title: "Product launch" },
  }),
);
const boardId = created.board.id;
const detail = await json(
  await setup.request.get(`${api}/boards/${boardId}`, { headers }),
);
const columns = detail.columns;
for (const [column, title, priority, due] of [
  [0, "Write the launch announcement", "high", 2],
  [0, "Record the product tour", "medium", 5],
  [1, "Set up analytics events", "urgent", 1],
  [1, "Fix the invite email layout", "medium", 3],
  [2, "Publish the changelog", "low", -1],
]) {
  await json(
    await setup.request.post(`${api}/boards/${boardId}/tasks`, {
      headers,
      data: {
        columnId: columns[column].id,
        title,
        priority,
        dueDate: day(due),
      },
    }),
  );
}

// the recording
const context = await browser.newContext({
  viewport: size,
  recordVideo: { dir: workDir, size },
});
// a visible cursor and a caption, drawn by the page itself so they are in the video
await context.addInitScript(() => {
  const draw = () => {
    if (document.getElementById("rec-cursor")) return;
    const cursor = document.createElement("div");
    cursor.id = "rec-cursor";
    cursor.style.cssText =
      "position:fixed;z-index:2147483647;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;" +
      "background:rgba(250,204,21,.85);border:2px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.5);pointer-events:none;" +
      "transition:transform .06s linear";
    const caption = document.createElement("div");
    caption.id = "rec-caption";
    caption.style.cssText =
      "position:fixed;z-index:2147483647;left:50%;bottom:28px;transform:translateX(-50%);padding:10px 20px;border-radius:10px;" +
      "background:rgba(17,24,39,.88);color:#fff;font:600 20px system-ui,sans-serif;pointer-events:none;white-space:nowrap";
    caption.textContent = sessionStorage.getItem("rec-caption") ?? "";
    caption.style.display = caption.textContent ? "block" : "none";
    document.documentElement.append(cursor, caption);
    const place = (x, y) => {
      cursor.style.left = `${x}px`;
      cursor.style.top = `${y}px`;
      sessionStorage.setItem("rec-pos", `${x},${y}`);
    };
    const [x, y] = (sessionStorage.getItem("rec-pos") ?? "640,360")
      .split(",")
      .map(Number);
    place(x, y);
    addEventListener("mousemove", (e) => place(e.clientX, e.clientY), true);
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", draw);
  else draw();
});
const page = await context.newPage();

let at = { x: 640, y: 360 };
await page.goto(`${web}/sign-in`);
await page.mouse.move(at.x, at.y);

const caption = (text) =>
  page.evaluate((t) => {
    sessionStorage.setItem("rec-caption", t);
    const el = document.getElementById("rec-caption");
    if (el) {
      el.textContent = t;
      el.style.display = "block";
    }
  }, text);
const pause = (ms = 1200) => wait(ms);

/** Moves the pointer in small, spaced steps, easing in and out like a hand. */
async function glide(to, steps = 28, delay = 18) {
  const from = at;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const k = t * t * (3 - 2 * t);
    await page.mouse.move(
      from.x + (to.x - from.x) * k,
      from.y + (to.y - from.y) * k,
    );
    await wait(delay);
  }
  at = to;
}
async function center(locator, dy = 0) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("not on the page");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 + dy };
}
async function click(locator) {
  await glide(await center(locator));
  await wait(250);
  await page.mouse.down();
  await wait(70);
  await page.mouse.up();
}
const type = (text) => page.keyboard.type(text, { delay: 80 });

// scene 1: sign in with Try the demo
await caption("1  Sign in with one click");
await pause(1500);
await click(page.getByRole("button", { name: "Try the demo" }));
await page.getByText("Product launch").first().waitFor();
await pause(1500);
await caption("Your boards, ready to open");
await pause(1200);

// scene 2: a task, and a drag to another column
await click(page.locator(`a[href="/board/${boardId}"]`).first());
const todo = page.getByRole("region", { name: "Todo" });
const doing = page.getByRole("region", { name: "In Progress" });
await todo.getByText("Write the launch announcement").waitFor();
await caption("2  Add a task and drag it to another column");
await pause(1200);
await click(todo.getByRole("button", { name: "Add task", exact: true }));
const title = page.getByLabel("Title");
await title.waitFor();
await pause(500);
await type("Brief the support team");
await pause(700);
await click(page.getByRole("button", { name: "Create task" }));
const card = todo.getByText("Brief the support team");
await card.waitFor();
// the new card slides in: measure it once it has stopped
let box = await card.boundingBox();
for (let i = 0; i < 20; i++) {
  await wait(100);
  const next = await card.boundingBox();
  const still = next?.x === box?.x && next?.y === box?.y;
  box = next;
  if (still) break;
}
await pause(1200);
const drop = await doing.boundingBox();
if (!box || !drop) throw new Error("the board did not lay out");
await glide({ x: box.x + 30, y: box.y + box.height / 2 });
await wait(300);
await page.mouse.down();
await wait(300);
await glide({ x: drop.x + drop.width / 2, y: drop.y + 150 }, 45, 25);
await wait(300);
await page.mouse.up();
await doing.getByText("Brief the support team").waitFor();
await pause(1500);

// scene 3: an AI action, then a change made elsewhere appears on its own
await caption("3  Plan with AI, and watch updates arrive live");
await page.route("**/ai/tasks/generate", (route) =>
  route.fulfill({
    json: {
      success: true,
      data: {
        persisted: false,
        tasks: [
          { title: "Draft the press kit", description: "", priority: "high" },
          {
            title: "Book the launch webinar",
            description: "",
            priority: "medium",
          },
        ],
      },
    },
  }),
);
await pause(1000);
await click(todo.getByRole("button", { name: "Column actions" }));
await click(page.getByRole("menuitem", { name: /Generate with AI/ }));
const goal = page.getByLabel("Project goal");
await goal.waitFor();
await pause(500);
await type("Plan the launch");
await pause(600);
await click(page.getByRole("button", { name: "Generate tasks" }));
await page.getByText("Draft the press kit").waitFor();
await pause(1500);
await click(page.getByRole("button", { name: /Add all to/ }));
await page.getByRole("dialog").waitFor({ state: "hidden" });
await todo.getByText("Draft the press kit").waitFor();
await pause(1500);
await caption("A teammate adds a task: it appears without a reload");
await glide({ x: 640, y: 200 });
await pause(1000);
const teammate = await browser.newContext();
await teammate.request.post(`${api}/api/auth/sign-in/email`, {
  headers,
  data: demo,
});
await json(
  await teammate.request.post(`${api}/boards/${boardId}/tasks`, {
    headers,
    data: {
      columnId: columns[2].id,
      title: "Sign off the release notes",
      priority: "high",
      dueDate: day(1),
    },
  }),
);
await page
  .getByRole("region", { name: "Review" })
  .getByText("Sign off the release notes")
  .waitFor({ timeout: 10_000 });
await pause(2000);
await teammate.close();

const video = page.video();
await context.close();
await setup.close();
await browser.close();
if (video) {
  renameSync(await video.path(), target);
  console.log(`recorded ${target}`);
}
