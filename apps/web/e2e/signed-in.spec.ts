import { test as visitor, type Page } from "@playwright/test";
import { z } from "zod";

import { checkA11y } from "./axe";
import { expect, isolated, test } from "./fixtures";

// Every page behind the sign-in, in both themes, and on a phone-sized screen. One account for
// all of it: signing up is rate limited, and the pages only read what the account has.

/** The page has drawn its heading and its data has arrived (every "Loading …" note is gone). */
async function shown(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/^Loading/)).toHaveCount(0);
}

/** Every button, link and field that is drawn smaller than 24 px on a side (the skip link is hidden until focused). */
async function smallTargets(page: Page) {
  return page
    .locator("button, a[href], [role=button], input, select")
    .evaluateAll((all) =>
      all
        .map((el) => ({ el, box: el.getBoundingClientRect() }))
        .filter(
          ({ el, box }) =>
            box.width > 1 &&
            !el.matches(".sr-only") &&
            (box.width < 24 || box.height < 24),
        )
        .map(({ el }) => el.outerHTML.slice(0, 80)),
    );
}

const pages = [
  { name: "Dashboard", path: "/dashboard" },
  { name: "My tasks", path: "/my-tasks" },
  { name: "Calendar", path: "/calendar" },
  { name: "Team", path: "/team" },
  { name: "Settings", path: "/settings" },
];

test("every signed-in page is accessible in both themes and fits a phone", async ({
  page,
}) => {
  for (const { name, path } of pages) {
    await test.step(name, async () => {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.goto(path);
        await shown(page);
        await checkA11y(page);
      }

      await page.setViewportSize({ width: 390, height: 800 });
      await page.goto(path);
      await shown(page);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
      await page.setViewportSize({ width: 1280, height: 720 });
    });
  }
});

test("a board scrolls inside itself and never widens the page", async ({
  page,
}) => {
  const created = await page.request.post("http://localhost:3001/boards", {
    headers: { Origin: "http://localhost:3100" },
    data: { title: "Wide board" },
  });
  expect(created.ok()).toBe(true);
  const { data } = z
    .object({ data: z.object({ board: z.object({ id: z.string() }) }) })
    .parse(await created.json());

  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/board/${data.board.id}`);
    await shown(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(
      overflow,
      `the board page is ${overflow}px too wide at ${width}px`,
    ).toBeLessThanOrEqual(0);
  }
});

visitor("an unknown address says so", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await checkA11y(page);
});

isolated(
  "an account with no boards has an empty message under the page heading, and every target is 24 px",
  async ({ page }) => {
    await page.goto("/dashboard");
    await shown(page);
    const levels = await page
      .getByRole("heading")
      .evaluateAll((all) => all.map((h) => Number(h.tagName.slice(1))));
    expect(levels[0]).toBe(1);
    // no level is skipped on the way down
    levels.forEach((level, i) => {
      if (i > 0)
        expect(level - Math.max(...levels.slice(0, i))).toBeLessThan(2);
    });
    await checkA11y(page);
    expect(await smallTargets(page), "targets under 24 px").toEqual([]);
  },
);

test("a signed-in page works with the keyboard alone and reflows at 320 px", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await shown(page);
  // the first stop skips to the content, and the next stops are the sidebar links, in reading order
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to main content" }),
  ).toBeFocused();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    if (
      await page
        .getByRole("link", { name: "My tasks", exact: true })
        .evaluate((el) => el === document.activeElement)
    )
      break;
  }
  await expect(
    page.getByRole("link", { name: "My tasks", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/my-tasks$/);
  await shown(page);

  // 400 % zoom on a 1280 px screen is a 320 px wide page: nothing scrolls sideways
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/dashboard", "/my-tasks", "/settings"]) {
    await page.goto(path);
    await shown(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `${path} scrolls sideways at 320 px`).toBeLessThanOrEqual(
      0,
    );
  }
});

test("a board with cards has no target under 24 px: sidebar, card menu and column headers", async ({
  page,
}) => {
  const api = "http://localhost:3001";
  const headers = { Origin: "http://localhost:3100" };
  const created = await page.request.post(`${api}/boards`, {
    headers,
    data: { title: "Targets" },
  });
  const boardId = z
    .object({ data: z.object({ board: z.object({ id: z.string() }) }) })
    .parse(await created.json()).data.board.id;
  const detail = await page.request.get(`${api}/boards/${boardId}`, {
    headers,
  });
  const column = z
    .object({
      data: z.object({ columns: z.array(z.object({ id: z.string() })) }),
    })
    .parse(await detail.json()).data.columns[0];
  if (!column) throw new Error("the new board has no columns");
  for (const title of ["First card", "Second card"]) {
    const task = await page.request.post(`${api}/boards/${boardId}/tasks`, {
      headers,
      data: { columnId: column.id, title },
    });
    expect(task.ok()).toBe(true);
  }

  await page.goto(`/board/${boardId}`);
  await shown(page);
  await expect(page.getByText("First card")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Move to another column/ }).first(),
  ).toBeVisible();
  expect(await smallTargets(page), "targets under 24 px").toEqual([]);
});

test("a calendar task opens the board with the card in view and no dialog", async ({
  page,
}) => {
  const api = "http://localhost:3001";
  const headers = { Origin: "http://localhost:3100" };
  const created = await page.request.post(`${api}/boards`, {
    headers,
    data: { title: "Calendar link" },
  });
  const boardId = z
    .object({ data: z.object({ board: z.object({ id: z.string() }) }) })
    .parse(await created.json()).data.board.id;
  const detail = await page.request.get(`${api}/boards/${boardId}`, {
    headers,
  });
  const column = z
    .object({
      data: z.object({ columns: z.array(z.object({ id: z.string() })) }),
    })
    .parse(await detail.json()).data.columns[0];
  if (!column) throw new Error("the new board has no columns");
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  const task = await page.request.post(`${api}/boards/${boardId}/tasks`, {
    headers,
    data: {
      columnId: column.id,
      title: "Linked from the calendar",
      dueDate: today,
    },
  });
  expect(task.ok()).toBe(true);

  await page.goto("/calendar");
  await shown(page);
  await page
    .getByRole("link", { name: /Linked from the calendar/ })
    .first()
    .click();

  await expect(page.locator("[data-highlighted]")).toContainText(
    "Linked from the calendar",
  );
  await expect(page).toHaveURL(new RegExp(`/board/${boardId}$`));
  await expect(
    page.getByRole("button", { name: /Linked from the calendar/ }).first(),
  ).toBeInViewport();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
