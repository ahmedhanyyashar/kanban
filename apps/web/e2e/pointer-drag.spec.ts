import type { Page } from "@playwright/test";
import { z } from "zod";

import { expect, isolated } from "./fixtures";

// A card dragged with the mouse into the last column lands there: at 1440x900 the last column is
// partly beyond the viewport, and on a board with many cards the columns are taller than it.

isolated.use({ viewport: { width: 1440, height: 900 } });

const api = "http://localhost:3001";
const headers = { Origin: "http://localhost:3100" };

/** A board whose Todo column holds "Move me" and many cards, and whose Done holds `doneTitles`. */
async function boardWithTask(page: Page, doneTitles: string[]) {
  const created = await page.request.post(`${api}/boards`, {
    headers,
    data: { title: "Pointer drag" },
  });
  const boardId = z
    .object({ data: z.object({ board: z.object({ id: z.string() }) }) })
    .parse(await created.json()).data.board.id;
  const detail = await page.request.get(`${api}/boards/${boardId}`, {
    headers,
  });
  const columns = z
    .object({
      data: z.object({
        columns: z.array(z.object({ id: z.string(), title: z.string() })),
      }),
    })
    .parse(await detail.json()).data.columns;
  const idOf = (title: string) => {
    const column = columns.find((c) => c.title === title);
    if (!column) throw new Error(`the new board has no ${title} column`);
    return column.id;
  };

  const add = async (title: string, column: string) => {
    const task = await page.request.post(`${api}/boards/${boardId}/tasks`, {
      headers,
      data: { columnId: idOf(column), title },
    });
    expect(task.ok()).toBe(true);
  };
  await add("Move me", "Todo");
  for (let i = 1; i <= 10; i++) await add(`Todo card ${i}`, "Todo");
  for (let i = 1; i <= 6; i++) await add(`Review card ${i}`, "Review");
  for (const title of doneTitles) await add(title, "Done");

  await page.goto(`/board/${boardId}`);
  await expect(page.getByText("Move me")).toBeVisible();
}

/** Drags the card from Todo like a person, ending inside the part of Done that is on screen. */
async function dragIntoDone(page: Page) {
  const card = page
    .getByRole("region", { name: "Todo" })
    .getByRole("button", { name: /Move me/ })
    .first();
  const from = await card.boundingBox();
  const done = await page.getByRole("region", { name: "Done" }).boundingBox();
  const viewport = page.viewportSize();
  if (!from || !done || !viewport) throw new Error("the board is not laid out");
  const x = (Math.max(done.x, 0) + viewport.width) / 2;
  const y = Math.min(done.y + 160, viewport.height - 100);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + 20, {
    steps: 5,
  });
  await page.mouse.move(x, y, { steps: 40 });
  await page.mouse.up();
}

for (const [name, doneTitles] of [
  ["an empty Done", []],
  ["a Done holding cards", ["First done", "Second done"]],
] as const) {
  isolated(
    `a card dragged with the mouse into ${name} lands there`,
    async ({ page }) => {
      await boardWithTask(page, [...doneTitles]);
      await dragIntoDone(page);
      const done = page.getByRole("region", { name: "Done" });
      await expect(done.getByText("Move me")).toBeVisible();
      await page.reload();
      await expect(done.getByText("Move me")).toBeVisible();
    },
  );
}
