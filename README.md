# Flowboard

A collaborative kanban board with AI task planning, built as one full-stack TypeScript project: a React app and a NestJS API on PostgreSQL, sharing typed contracts.

**[Open the live demo](https://kanban.x10w1hqvjn1e6.eu-north-1.cs.amazonlightsail.com/sign-in?demo=1)**: one click, no sign-up, a shared sample workspace.

| Evidence  | Where to look                                                                                                                                                                           |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CI        | [Lint, types, tests and build gate every change](.github/workflows/ci.yml), with [security scans](.github/workflows/security.yml) and [accessibility scans](.github/workflows/a11y.yml) |
| Tests     | Unit tests, API tests on a real PostgreSQL, browser tests in Chromium, Firefox and WebKit, axe scans in both themes, Lighthouse thresholds                                              |
| Decisions | [Why each main choice was made](docs/decisions.md) and the [system map](docs/architecture.md)                                                                                           |
| Limits    | [What it does not do, each with the point at which it would](docs/known-limitations.md); the [vendors it depends on](docs/known-limitations.md#vendors)                                 |
| Release   | [Changelog](CHANGELOG.md), [release checklist](docs/release-checklist.md), [deploying and rolling back](docs/deploying.md)                                                              |

![Sign in, move a card, draft tasks with AI and watch a teammate's change arrive live](docs/images/demo.gif)

## Screenshots

|                                                        |                                                            |
| ------------------------------------------------------ | ---------------------------------------------------------- |
| ![Landing page](docs/images/landing.png)               | ![Dashboard](docs/images/dashboard.png)                    |
| ![The board](docs/images/board.png)                    | ![The board in the dark theme](docs/images/board-dark.png) |
| ![A task opened from the board](docs/images/task.png)  | ![My tasks](docs/images/my-tasks.png)                      |
| ![The calendar of due dates](docs/images/calendar.png) | ![The board on a phone](docs/images/board-mobile.png)      |

A short recording of the app is in [docs/images/demo.webm](docs/images/demo.webm). `node scripts/showcase.mjs` retakes the screenshots against a running stack (see the script's header).

## Features

- **Boards:** columns and tasks with a priority, an assignee and a due date. Cards move by pointer or by keyboard, and columns can be added, renamed and removed.
- **Live updates:** a teammate's change appears on your board without a reload, and you see who else is viewing.
- **Teams:** invite people to a board as owner, admin or member; the API enforces what each may do, and the UI hides what it would refuse. Every board has an activity log and a summary.
- **AI:** describe a goal and review the drafted tasks before anything is saved, break one task into subtasks, or summarise a board's progress.
- **Around the boards:** a dashboard, My tasks, a calendar of due dates, a team page and a command menu (Ctrl K).
- **Everywhere:** light and dark themes, a layout that fits a phone, and keyboard access throughout.

## What is worth a look

- **One contract:** the API's OpenAPI document is generated and checked in CI, and the web app calls the API only through the typed client made from it.
- **Tested at every level:** unit tests, API end-to-end tests on a real PostgreSQL, browser tests in Chromium, Firefox and WebKit, accessibility scans in both themes, and Lighthouse thresholds.
- **A gated pipeline:** lint, types, tests and build must pass, with pinned actions, Trivy, CodeQL and gitleaks scans, and a commit-message check. The repository rules are in `.github/rulesets/main.json`.
- **Written down:** the reasons for the main choices are in [docs/decisions.md](docs/decisions.md), the system map in [docs/architecture.md](docs/architecture.md) and the known gaps in [docs/known-limitations.md](docs/known-limitations.md).

## Stack

- **Web:** React 19, Vite, react-router, TanStack Query, Tailwind and shadcn (in `packages/ui`).
- **API:** NestJS, Prisma, PostgreSQL, better-auth, OpenAPI.
- **Quality:** Vitest, Testcontainers, Playwright, axe, Lighthouse, GitHub Actions.

## Layout

| Path                  | What it holds                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| `apps/web`            | The single-page app                                                                                  |
| `apps/backend`        | The API                                                                                              |
| `packages/ui`         | shadcn components, blocks, theme                                                                     |
| `packages/api-client` | Typed client generated from the API's OpenAPI document                                               |
| `packages/shared`     | Contracts and permissions used by both apps                                                          |
| `docs`                | [Decisions](docs/decisions.md), [known limitations](docs/known-limitations.md), the OpenAPI document |

## Run it locally

Needs Node 24, pnpm and Docker.

```sh
pnpm install
cp apps/backend/.env.example apps/backend/.env
cp apps/web/.env.example apps/web/.env
pnpm db:up
pnpm db:deploy
pnpm dev
```

The web app runs on http://localhost:3100 and the API on http://localhost:3001 (docs at `/docs`).

## Commands

| Command                  | What it does                                      |
| ------------------------ | ------------------------------------------------- |
| `pnpm dev`               | Run every app in watch mode                       |
| `pnpm lint`              | Lint                                              |
| `pnpm check-types`       | Type-check                                        |
| `pnpm test`              | Unit tests                                        |
| `pnpm build`             | Build everything                                  |
| `pnpm api:generate`      | Rebuild the OpenAPI document and the typed client |
| `pnpm db:up` / `db:down` | Start or stop the local database                  |

Per-app scripts, environment and structure are in `apps/backend/README.md` and `apps/web/README.md`. Contributor and agent rules are in [AGENTS.md](AGENTS.md).
