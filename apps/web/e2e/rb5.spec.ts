import type { Page } from "@playwright/test";
import { test as visitor } from "@playwright/test";
import { z } from "zod";

import { expect, test } from "./fixtures";

// The screens the client-states batch added, against the real API: a failed read and its retry, a
// board renamed, recoloured and deleted, a role chosen and changed, single AI drafts, the empty
// messages, and a task opened from its link.

const api = "http://localhost:3001";
const origin = "http://localhost:3100";
const headers = { Origin: origin };

const boardResponse = z.object({
  data: z.object({
    board: z.object({ id: z.string(), title: z.string(), color: z.string() }),
    columns: z
      .array(z.object({ id: z.string(), title: z.string() }))
      .optional(),
  }),
});

async function makeBoard(page: Page, title: string): Promise<string> {
  const response = await page.request.post(`${api}/boards`, {
    headers,
    data: { title },
  });
  expect(response.ok()).toBe(true);
  return boardResponse.parse(await response.json()).data.board.id;
}

test("a failed read on the dashboard shows an error and a retry that recovers", async ({
  page,
}) => {
  let failing = true;
  await page.route(/localhost:3001\/boards(\?.*)?$/, (route) =>
    failing ? route.abort() : route.continue(),
  );
  await page.goto("/dashboard");
  await expect(page.getByText("Could not load your boards")).toBeVisible();
  failing = false;
  await page
    .getByRole("alert")
    .getByRole("button", { name: "Try again" })
    .click();
  await expect(page.getByText("Could not load your boards")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("a failed read on every other page shows an error with a retry", async ({
  page,
}) => {
  for (const { path, what } of [
    { path: "/my-tasks", what: "your tasks" },
    { path: "/team", what: "people" },
    { path: "/calendar", what: "the calendar" },
  ]) {
    await test.step(path, async () => {
      let failing = true;
      await page.route(/localhost:3001\/(?!api\/auth)/, (route) =>
        failing ? route.abort() : route.continue(),
      );
      await page.goto(path);
      await expect(page.getByText(`Could not load ${what}`)).toBeVisible();
      failing = false;
      await page
        .getByRole("alert")
        .getByRole("button", { name: "Try again" })
        .click();
      await expect(page.getByText(`Could not load ${what}`)).toHaveCount(0);
      await page.unroute(/localhost:3001\/(?!api\/auth)/);
    });
  }
});

test("a board that fails to load shows an error with a retry", async ({
  page,
}) => {
  const id = await makeBoard(page, "Flaky board");
  let failing = true;
  await page.route(new RegExp(`localhost:3001/boards/${id}$`), (route) =>
    failing ? route.abort() : route.continue(),
  );
  await page.goto(`/board/${id}`);
  await expect(page.getByText("This board could not be loaded")).toBeVisible();
  failing = false;
  await page
    .getByRole("alert")
    .getByRole("button", { name: "Try again" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Flaky board" }),
  ).toBeVisible();
});

test("a board is renamed, recoloured and deleted", async ({ page }) => {
  const id = await makeBoard(page, "Before");
  await page.goto(`/board/${id}`);

  await page.getByRole("button", { name: "Edit board" }).click();
  await page.getByLabel("Board name").fill("After");
  await page
    .locator("label")
    .filter({ has: page.getByRole("radio", { name: "Teal" }) })
    .click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "After" }),
  ).toBeVisible();

  const read = await page.request.get(`${api}/boards/${id}`, { headers });
  const board = boardResponse.parse(await read.json()).data.board;
  expect(board.title).toBe("After");
  expect(board.color.toLowerCase()).toBe("#2c9c8f");

  await page.getByRole("button", { name: "Delete board" }).click();
  await page.getByRole("button", { name: "Delete board" }).last().click();
  await expect(page).toHaveURL(/\/dashboard/);
  const gone = await page.request.get(`${api}/boards/${id}`, { headers });
  expect(gone.status()).toBe(404);
});

test("a role is chosen when inviting and changed afterwards", async ({
  page,
  request,
}) => {
  const invitee = {
    name: "Second Person",
    email: `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
    password: "Qv7-lantern-orbit-52",
  };
  const signUp = await request.post(`${api}/api/auth/sign-up/email`, {
    headers,
    data: invitee,
  });
  expect(signUp.ok(), "sign-up is rate limited: wait a minute").toBe(true);
  const id = await makeBoard(page, "Roles");

  await page.goto(`/board/${id}`);
  await page.getByRole("button", { name: "Members" }).click();
  await page.getByLabel("Invite by email").fill(invitee.email);
  await page.getByLabel("Role", { exact: true }).selectOption("admin");
  await page.getByRole("button", { name: "Invite" }).click();

  const role = page.getByLabel("Role of Second Person");
  await expect(role).toHaveValue("admin");
  await role.selectOption("member");
  await expect(role).toHaveValue("member");
  await page.reload();
  await page.getByRole("button", { name: "Members" }).click();
  await expect(page.getByLabel("Role of Second Person")).toHaveValue("member");
});

test("single AI drafts are added one at a time", async ({ page }) => {
  const id = await makeBoard(page, "Drafts");
  await page.route("**/ai/tasks/generate", (route) =>
    route.fulfill({
      json: {
        success: true,
        data: {
          persisted: false,
          tasks: [
            { title: "First draft", description: "", priority: "high" },
            { title: "Second draft", description: "", priority: "low" },
          ],
        },
      },
    }),
  );
  await page.goto(`/board/${id}`);
  const todo = page.getByRole("region", { name: "Todo" });
  await todo.getByRole("button", { name: "Column actions" }).click();
  await page.getByRole("menuitem", { name: /Generate with AI/ }).click();
  await page.getByLabel("Project goal").fill("Plan it");
  await page.getByRole("button", { name: "Generate tasks" }).click();

  await page.getByRole("button", { name: /Add "First draft" to/ }).click();
  // the dialog stays open with the draft not yet added, and only the added one reaches the column
  await expect(
    page.getByRole("button", { name: /Add "Second draft" to/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Add "First draft" to/ }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(todo.getByText("First draft")).toBeVisible();
  await expect(todo.getByText("Second draft")).toHaveCount(0);
});

test("empty boards, columns and filters say so", async ({ page }) => {
  const id = await makeBoard(page, "Quiet");
  await page.goto(`/board/${id}`);
  await expect(
    page.getByText(
      "This board has no tasks yet. Add one, or draft some with AI.",
    ),
  ).toBeVisible();

  await page.goto("/my-tasks");
  await expect(page.getByText("No tasks assigned to you")).toBeVisible();
});

test("a task link opens the task", async ({ page }) => {
  const id = await makeBoard(page, "Linked");
  const board = await page.request.get(`${api}/boards/${id}`, { headers });
  const columns = z
    .object({
      data: z.object({ columns: z.array(z.object({ id: z.string() })) }),
    })
    .parse(await board.json()).data.columns;
  const column = columns[0];
  if (!column) throw new Error("the new board has no columns");
  const created = await page.request.post(`${api}/boards/${id}/tasks`, {
    headers,
    data: { columnId: column.id, title: "Open me by link" },
  });
  expect(created.ok()).toBe(true);
  const taskId = z
    .object({ data: z.object({ task: z.object({ id: z.string() }) }) })
    .parse(await created.json()).data.task.id;

  await page.goto(`/board/${id}?task=${taskId}`);
  await expect(page.getByLabel("Title")).toHaveValue("Open me by link");
  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue("Open me by link");
});

test("an empty column and an empty filter result say so", async ({ page }) => {
  const id = await makeBoard(page, "Filtered");
  const board = await page.request.get(`${api}/boards/${id}`, { headers });
  const column = z
    .object({
      data: z.object({ columns: z.array(z.object({ id: z.string() })) }),
    })
    .parse(await board.json()).data.columns[0];
  if (!column) throw new Error("the new board has no columns");
  const created = await page.request.post(`${api}/boards/${id}/tasks`, {
    headers,
    data: { columnId: column.id, title: "Only task" },
  });
  expect(created.ok()).toBe(true);

  await page.goto(`/board/${id}`);
  const doing = page.getByRole("region", { name: "In Progress" });
  await expect(doing.getByText("No tasks yet.")).toBeVisible();

  await page.getByPlaceholder(/^Search tasks/).fill("no such task");
  await expect(
    page.getByText("No tasks match these filters. Clear them to see all"),
  ).toBeVisible();
  await expect(
    doing.getByText("No tasks here match the filters."),
  ).toBeVisible();
});

test("a failed task save says why, keeps the input and disables the button while sending", async ({
  page,
}) => {
  const id = await makeBoard(page, "Forms");
  await page.route(
    new RegExp(`localhost:3001/boards/${id}/tasks$`),
    async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return route.fulfill({
        status: 500,
        json: { success: false, message: "The task could not be saved." },
      });
    },
  );
  await page.goto(`/board/${id}`);
  const todo = page.getByRole("region", { name: "Todo" });
  await todo.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByLabel("Title").fill("Keep this text");
  const submit = page.getByRole("button", { name: "Create task" });
  await submit.click();
  await expect(submit).toBeDisabled();

  await expect(page.locator("[data-sonner-toast]")).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Keep this text");
  await expect(submit).toBeEnabled();
});

visitor(
  "a failed sign-in says why, keeps the email and disables the button while sending",
  async ({ page }) => {
    await page.route("**/api/auth/sign-in/email", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.fulfill({
        status: 401,
        json: { message: "Invalid email or password" },
      });
    });
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill("someone@example.com");
    await page.getByLabel("Password").fill("not-the-password-1");
    const submit = page.getByRole("button", { name: /^Sign In|Signing in/ });
    await submit.click();
    await expect(submit).toBeDisabled();

    await expect(page.getByText("Invalid email or password")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveValue("someone@example.com");
    await expect(submit).toBeEnabled();
  },
);
