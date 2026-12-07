import { expect, isolated } from "./fixtures";

// A task added to the last column stays in it.

isolated("a task added to the last column shows there", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Create a board" }).click();
  await page.getByLabel("Board name").fill("Launch");
  await page.getByRole("button", { name: "Create board" }).click();
  await expect(page).toHaveURL(/\/board\//);

  const done = page.getByRole("region", { name: "Done" });
  await done.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByLabel("Title").fill("Ship it");
  await page.getByRole("button", { name: "Create task" }).click();
  await expect(done.getByText("Ship it")).toBeVisible();

  await page.reload();
  await expect(done.getByText("Ship it")).toBeVisible();
});

isolated(
  "add task on another column, close, then add on the last",
  async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Create a board" }).click();
    await page.getByLabel("Board name").fill("Launch");
    await page.getByRole("button", { name: "Create board" }).click();
    await expect(page).toHaveURL(/\/board\//);

    const done = page.getByRole("region", { name: "Done" });
    const review = page.getByRole("region", { name: "Review" });
    await review.getByRole("button", { name: "Add task", exact: true }).click();
    await expect(page.getByRole("combobox", { name: "Column" })).toContainText(
      "Review",
    );
    await page.keyboard.press("Escape");
    await done.getByRole("button", { name: "Add task", exact: true }).click();
    await expect(page.getByRole("combobox", { name: "Column" })).toContainText(
      "Done",
    );
    await page.getByLabel("Title").fill("Again");
    await page.getByRole("button", { name: "Create task" }).click();
    await expect(done.getByText("Again")).toBeVisible();
  },
);

isolated(
  "a task whose column is picked in the form lands there",
  async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Create a board" }).click();
    await page.getByLabel("Board name").fill("Launch");
    await page.getByRole("button", { name: "Create board" }).click();
    await expect(page).toHaveURL(/\/board\//);

    const done = page.getByRole("region", { name: "Done" });
    const todo = page.getByRole("region", { name: "Todo" });
    await todo.getByRole("button", { name: "Add task", exact: true }).click();
    await page.getByLabel("Title").fill("Picked");
    await page.getByRole("combobox", { name: "Column" }).click();
    await page.getByRole("option", { name: "Done" }).click();
    await page.getByRole("button", { name: "Create task" }).click();
    await expect(done.getByText("Picked")).toBeVisible();
  },
);
