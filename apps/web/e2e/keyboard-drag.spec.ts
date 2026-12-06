import { expect, test } from "./fixtures";

// The board's drag works without a pointer: focus a card, space picks it up, arrows move it, space drops it.

test("a card is picked up, moved across columns and dropped with the keyboard alone", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Create a board" }).first().click();
  await page.getByLabel("Board name").fill("Keyboard drag");
  await page.getByRole("button", { name: "Create board" }).click();
  await expect(page).toHaveURL(/\/board\//);

  const todo = page.getByRole("region", { name: "Todo" });
  const doing = page.getByRole("region", { name: "In Progress" });
  await todo.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByLabel("Title").fill("Move me");
  await page.getByRole("button", { name: "Create task" }).click();
  await expect(todo.getByText("Move me")).toBeVisible();

  const card = todo.getByRole("button", { name: /Move me/ }).first();
  await card.focus();
  await page.keyboard.press("Space");
  await expect(page.getByText("Picked up Move me.")).toBeAttached();
  // the board measures its columns just after the pick-up; an arrow pressed in that moment is lost
  await page.waitForTimeout(300);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/Move me is over .*In Progress/)).toBeAttached();
  await page.keyboard.press("Space");
  await expect(page.getByText(/Move me was dropped over/)).toBeAttached();

  await expect(doing.getByText("Move me")).toBeVisible();
  await expect(todo.getByText("Move me")).toHaveCount(0);
  await page.reload();
  await expect(doing.getByText("Move me")).toBeVisible();
});
