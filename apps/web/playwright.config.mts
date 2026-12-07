import { defineConfig, devices } from "@playwright/test";

const signedIn = [
  "**/ai.spec.ts",
  "**/auth.spec.ts",
  "**/journey.spec.ts",
  "**/keyboard-drag.spec.ts",
  "**/last-column.spec.ts",
  "**/screen-states.spec.ts",
  "**/signed-in.spec.ts",
];

// The public-page scans need no API: a job that runs only those sets E2E_API=off.
const withApi = process.env["E2E_API"] !== "off";

export default defineConfig({
  testDir: "./e2e",
  // a signed-in session made once through the API, for the specs that are not about signing in
  ...(withApi ? { globalSetup: "./e2e/global-setup.ts" } : {}),
  // One worker on purpose: the specs share one account and one database with no isolation between them, and
  // sign-up is rate limited (five a minute), so a single worker keeps the count and the data known.
  workers: 1,
  retries: process.env["CI"] ? 1 : 0,
  reporter: [["html", { outputFolder: "./.reports/playwright/html" }]],
  outputDir: "./.reports/playwright/results",
  use: { baseURL: "http://localhost:3100", trace: "on-first-retry" },
  // the engines people use, and a phone-sized screen. The signed-in specs run in one engine:
  // they need the API, and the engines differ little in what they check.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
      testIgnore: signedIn,
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      testIgnore: signedIn,
    },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testIgnore: signedIn },
  ],
  webServer: [
    ...(withApi
      ? [
          {
            // the built API the signed-in specs talk to (`pnpm --filter web test:e2e` builds it first); it needs
            // DATABASE_URL and the auth settings in its environment. A server already running on the port is reused.
            command: "pnpm --filter backend start",
            url: "http://localhost:3001/health/live",
            // sign-up and sign-in stay limited; the run raises the limit, so the specs that sign up do not trip it
            env: {
              AUTH_ATTEMPTS_PER_MINUTE: "1000",
              API_REQUESTS_PER_MINUTE: "10000",
            },
            reuseExistingServer: !process.env["CI"],
            timeout: 120_000,
          },
        ]
      : []),
    {
      // the app built for these specs (`pnpm build:e2e`, which points it at the API on 3001), served by vite preview
      command:
        "pnpm exec vite preview --port 3100 --strictPort --outDir dist-e2e",
      url: "http://localhost:3100",
      reuseExistingServer: !process.env["CI"],
    },
  ],
});
