import { expect, test } from "@playwright/test";

// The landing page's "Live demo" signs in as the demo account with one press, no second button on the sign-in page.

test("Live demo on the landing page signs in with one click", async ({
  page,
  request,
}) => {
  // the demo account exists on the live service; here it is made through the API (it may already exist)
  await request.post("http://localhost:3001/api/auth/sign-up/email", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Demo",
      email: "demo-e2e@example.com",
      password: "Qv7-lantern-orbit-52",
    },
  });

  await page.goto("/");
  await page.getByRole("link", { name: "Live demo" }).first().click();

  await expect(page).toHaveURL(/\/dashboard|\/boards|\/app/);
  await expect(page.getByRole("heading", { name: "Sign In" })).toHaveCount(0);
  await expect(
    page.getByRole("heading", { level: 1, name: /welcome back|dashboard/i }),
  ).toBeVisible();
});
