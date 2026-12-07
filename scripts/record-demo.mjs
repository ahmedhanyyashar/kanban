// Records the README demo: one continuous journey through the app at an easy pace, with Playwright.
// No text is added to the page. The only thing drawn on top of the app is a small round pointer, because a
// browser recording does not show the mouse; set DEMO_CURSOR=0 to leave it out.
//
// The journey: sign in with "Try the demo", open a board, add a task and drag it to another column, open a task
// and break it down with AI, add a column and move a card there with the "Move to" menu,
// draft tasks with AI, watch a teammate appear and add a task live, read the AI summary, and the
// activity log, then the command menu, the calendar, My tasks, the team page and the dark theme.
// The model's answers are replaced in the browser, as in the browser tests; nothing else is faked.
//
// Run against the stack of the browser tests: the API on 3001 and the web app built with
// `pnpm --filter web build:e2e` on 3100 (`vite preview`), with a database up. The e2e build has the demo account
// (VITE_DEMO_EMAIL in apps/web/.env.e2e); the script makes the account, a teammate and the board through the API.
//
//   node scripts/record-demo.mjs [output.webm]
//
// Then make the MP4, GIF and poster: node <tools>/bin/tools.js video <output.webm>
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
const mate = {
  name: "Priya Nair",
  email: "priya-demo@example.com",
  password: "Qv7-lantern-orbit-53",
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
    throw new Error(
      `${response.url()} answered ${response.status()} ${await response.text()}`,
    );
  return (await response.json()).data;
}

const browser = await chromium.launch();

// the data, made before the recording starts: the demo account, a teammate, a board and a few tasks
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
// start from a clean list of boards, so the dashboard shows only this one
const old = await json(await setup.request.get(`${api}/boards`, { headers }));
for (const b of old.boards ?? old)
  await setup.request.delete(`${api}/boards/${b.id}`, { headers });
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
for (const [column, title, priority, due, description] of [
  [
    0,
    "Write the launch announcement",
    "high",
    2,
    "Short post for the blog and the newsletter.",
  ],
  [0, "Record the product tour", "medium", 5],
  [1, "Set up analytics events", "urgent", 1],
  [1, "Fix the invite email layout", "medium", 3],
  [2, "Publish the changelog", "low", -1],
  [2, "Review the pricing page", "medium", 8],
]) {
  await json(
    await setup.request.post(`${api}/boards/${boardId}/tasks`, {
      headers,
      data: {
        columnId: columns[column].id,
        title,
        priority,
        dueDate: day(due),
        ...(description ? { description } : {}),
      },
    }),
  );
}
// the teammate: an account on the board, who opens it a little later
const teammate = await browser.newContext();
await teammate.request.post(`${api}/api/auth/sign-up/email`, {
  headers,
  data: mate,
});
await json(
  await setup.request.post(`${api}/boards/${boardId}/members`, {
    headers,
    data: { email: mate.email, role: "member" },
  }),
);

// the recording
const context = await browser.newContext({
  viewport: size,
  recordVideo: { dir: workDir, size },
});
if (process.env.DEMO_CURSOR !== "0") {
  // a recording does not show the mouse: a small round pointer follows it, with no text
  await context.addInitScript(() => {
    const draw = () => {
      if (document.getElementById("rec-cursor")) return;
      const cursor = document.createElement("div");
      cursor.id = "rec-cursor";
      cursor.style.cssText =
        "position:fixed;z-index:2147483647;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;" +
        "background:rgba(250,204,21,.85);border:2px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.5);pointer-events:none";
      document.documentElement.append(cursor);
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
}
const page = await context.newPage();
const started = Date.now();
const mark = (label) =>
  console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${label}`);

let at = { x: 640, y: 360 };
await page.goto(`${web}/sign-in`);
await page.mouse.move(at.x, at.y);

// the model's answers, replaced in the browser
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
          {
            title: "Prepare the customer email",
            description: "",
            priority: "low",
          },
        ],
      },
    },
  }),
);
await page.route("**/ai/tasks/breakdown", (route) =>
  route.fulfill({
    json: {
      success: true,
      data: {
        subtasks: [
          {
            title: "Outline the key message",
            description: "",
            priority: "high",
          },
          {
            title: "Write the first draft",
            description: "",
            priority: "medium",
          },
          {
            title: "Get a review from the team",
            description: "",
            priority: "low",
          },
        ],
      },
    },
  }),
);
await page.route("**/ai/summary", (route) =>
  route.fulfill({
    json: {
      success: true,
      data: {
        summary: {
          headline:
            "The launch is on track: the build work is moving and the content is next.",
          completed: ["The changelog is published"],
          inProgress: [
            "Analytics events are being set up",
            "The invite email layout is being fixed",
          ],
          risks: ["The announcement is due soon and has no draft yet"],
          recommendations: [
            "Start the announcement this week",
            "Review the pricing page before launch",
          ],
        },
      },
    },
  }),
);

const pause = (ms = 1500) => wait(ms);

/** Moves the pointer in small, spaced steps, easing in and out like a hand. */
async function glide(to, steps = 30, delay = 18) {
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
async function center(locator) {
  await locator.waitFor();
  await locator.scrollIntoViewIfNeeded();
  await wait(500);
  const box = await locator.boundingBox();
  if (!box) throw new Error("not on the page");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
async function click(locator) {
  await glide(await center(locator));
  await wait(300);
  await page.mouse.down();
  await wait(80);
  await page.mouse.up();
}
const type = (text) => page.keyboard.type(text, { delay: 80 });
const key = async (name) => {
  await wait(300);
  await page.keyboard.press(name);
};

const mateSignIn = await teammate.request.post(
  `${api}/api/auth/sign-in/email`,
  { headers, data: { email: mate.email, password: mate.password } },
);
if (!mateSignIn.ok()) throw new Error("teammate sign-in failed");
const matePage = await teammate.newPage(); // opens the board before the person does
await matePage.goto(`${web}/board/${boardId}`);
// 1: sign in with Try the demo
await pause(1800);
await click(page.getByRole("button", { name: "Try the demo" }));
await page.getByText("Product launch").first().waitFor();
mark("dashboard");
await pause(1700);

// 2: open the board
const todo = page.getByRole("region", { name: "Todo" });
const doing = page.getByRole("region", { name: "In Progress" });
const review = page.getByRole("region", { name: "Review" });
await click(page.locator(`a[href="/board/${boardId}"]`).first());
await todo.getByText("Write the launch announcement").waitFor();
mark("board");
await pause(1700);

// a teammate opens the board: their avatar shows next to the board's buttons
const viewers = page.locator(`ul[aria-label="People viewing this board"]`);
for (let attempt = 0; attempt < 4; attempt++) {
  if (
    await viewers.waitFor({ timeout: 6000 }).then(
      () => true,
      () => false,
    )
  )
    break;
  await matePage.reload(); // the sockets sometimes miss each other: open the board again
}
await viewers.waitFor({ timeout: 6000 });
mark("teammate is viewing");
await pause(1800);

// 3: add a task, then drag it to another column
await click(todo.getByRole("button", { name: "Add task", exact: true }));
await page.getByLabel("Title").waitFor();
await pause(800);
await type("Brief the support team");
await pause(800);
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
mark("task added");
await pause(1600);
const drop = await doing.boundingBox();
if (!box || !drop) throw new Error("the board did not lay out");
await glide({ x: box.x + 30, y: box.y + box.height / 2 });
await wait(400);
await page.mouse.down();
await wait(400);
await glide({ x: drop.x + drop.width / 2, y: drop.y + 150 }, 50, 25);
await wait(400);
await page.mouse.up();
await doing.getByText("Brief the support team").waitFor();
mark("task dragged");
await pause(1700);

// 4: open a task, break it down with AI
await click(todo.getByText("Write the launch announcement"));
const dialog = page.getByRole("dialog");
await dialog.waitFor();
mark("task dialog");
await pause(1700);
await click(dialog.getByRole("button", { name: "AI breakdown" }));
await dialog.waitFor({ state: "hidden" });
await todo.getByText("Outline the key message").waitFor();
mark("task broken down");
await pause(1700);

// 5: add a column, then move a card into it with the Move to menu
await click(page.getByRole("button", { name: "Add column" }).first());
const columnName = page.getByLabel("Column name");
await columnName.waitFor();
await pause(700);
await type("Blocked");
await pause(700);
await click(
  page.getByRole("dialog").getByRole("button", { name: "Add column" }),
);
const blocked = page.getByRole("region", { name: "Blocked" });
await blocked.waitFor();
mark("column added");
await pause(1800);
const moveCard = review.getByText("Review the pricing page");
await glide(await center(moveCard));
await pause(800);
await click(
  page.getByRole("button", {
    name: "Move to another column (Review the pricing page)",
  }),
);
await pause(900);
await click(page.getByRole("menuitem", { name: "Move to Blocked" }));
await blocked.getByText("Review the pricing page").waitFor();
mark("moved with the menu");
await pause(1700);

// 7: draft tasks with AI
await click(todo.getByRole("button", { name: "Column actions" }));
await pause(900);
await click(page.getByRole("menuitem", { name: /Generate with AI/ }));
await page.getByLabel("Project goal").waitFor();
await pause(800);
await type("Plan the launch");
await pause(900);
await click(page.getByRole("button", { name: "Generate tasks" }));
await page.getByText("Draft the press kit").waitFor();
mark("AI drafts shown");
await pause(1700);
await click(page.getByRole("button", { name: /Add all to/ }));
await page.getByRole("dialog").waitFor({ state: "hidden" });
await todo.getByText("Draft the press kit").waitFor();
mark("AI tasks added");
await pause(1700);

// 8: the teammate adds a task and it appears without a reload
await glide({ x: 760, y: 220 });
await pause(1000);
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
await review.getByText("Sign off the release notes").waitFor({
  timeout: 10_000,
});
mark("live update");
await pause(1700);

// 9: the AI summary and the activity log
await click(page.getByRole("button", { name: "Summary" }));
await page.getByText("Risks and blockers").waitFor();
mark("summary");
await pause(1700);
await key("Escape");
await pause(1000);
await click(page.getByRole("button", { name: "Activity" }));
await pause(1700);
mark("activity");
await key("Escape");
await pause(1000);

// 10: the command menu, then the calendar
await key("Control+k");
await page.getByPlaceholder("Search boards or run a command…").waitFor();
await pause(800);
await type("Calendar");
await pause(1200);
await key("Enter");
await page.getByRole("heading", { name: "Calendar" }).waitFor();
mark("calendar");
await pause(1700);

// 11: My tasks and the team page
await click(page.getByRole("link", { name: "My tasks", exact: true }));
await page.getByRole("heading", { name: "My tasks" }).waitFor();
mark("my tasks");
await pause(1700);
await click(page.getByRole("link", { name: "Team", exact: true }));
await page.getByRole("heading", { name: "Team" }).waitFor();
mark("team");
await pause(1700);

// 12: the dark theme, on the board
await click(page.getByRole("link", { name: "Home", exact: true }));
await pause(1200);
await click(page.getByRole("button", { name: "Toggle theme" }));
mark("dark theme");
await pause(1700);
mark("end");

const video = page.video();
await context.close();
await teammate.close();
await setup.close();
await browser.close();
if (video) {
  renameSync(await video.path(), target);
  console.log(`recorded ${target}`);
}
