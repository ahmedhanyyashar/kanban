import { expect, test, type Page } from "@playwright/test";

import { checkA11y, settle } from "./axe";

// Automated checks find about a third of the issues: keep the manual review (screen reader, keyboard, zoom).

const pages = [
  { name: "Landing", path: "/" },
  { name: "Sign in", path: "/sign-in" },
  { name: "Sign up", path: "/sign-up" },
];

// The scan cannot read every colour the buttons use, so this catches the plain case it can miss: a label
// drawn in the same colour as its own background.
async function unreadableButtons(page: Page) {
  return page.locator('[data-slot="button"]').evaluateAll((buttons) => {
    // a canvas turns any colour notation (rgb, oklch) into the same four numbers
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d");
    const rgba = (colour: string) => {
      context?.clearRect(0, 0, 1, 1);
      if (context) context.fillStyle = colour;
      context?.fillRect(0, 0, 1, 1);
      return context?.getImageData(0, 0, 1, 1).data.join(",");
    };
    return buttons
      .filter((button) => {
        const style = getComputedStyle(button);
        return rgba(style.color) === rgba(style.backgroundColor);
      })
      .map((button) => button.textContent?.trim());
  });
}

// One visit per page: loading it and letting its reveals end are what cost, so every check shares them.
for (const { name, path } of pages) {
  test(`${name} has one heading and one main, and no accessibility violations in either theme`, async ({
    page,
  }) => {
    await page.goto(path);
    // scan once the page has drawn its heading, not before
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("main")).toHaveCount(1);
    await settle(page);

    // both themes: contrast and focus styles differ between them
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await checkA11y(page);
      if (path === "/") {
        expect(
          await unreadableButtons(page),
          `unreadable buttons (${colorScheme})`,
        ).toEqual([]);
      }
    }
  });
}

test.describe("Landing keyboard use", () => {
  test("the first tab stop skips to the main content", async ({
    page,
    browserName,
  }) => {
    // Playwright's WebKit leaves the visually hidden skip link out of the tab order (Shift+Tab from the first
    // stop reaches nothing before it), while Chromium and Firefox focus it: a browser difference, not a page defect
    test.skip(
      browserName === "webkit",
      "WebKit does not put the hidden skip link in the tab order",
    );
    await page.goto("/");
    // the first visit may reload while the dev server optimizes its dependencies: wait for the page itself
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();

    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    // focus is now inside the main content, past the navigation
    await expect(page.locator("main :focus")).toHaveCount(1);
  });
});

test.describe("with JavaScript turned off", () => {
  test.use({ javaScriptEnabled: false });

  test("the page says the app needs JavaScript instead of staying blank", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Flowboard needs JavaScript",
      }),
    ).toBeVisible();
  });
});
