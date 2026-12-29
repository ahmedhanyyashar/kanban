# Flowboard

A collaborative kanban board with AI task planning: a React app and a NestJS API on PostgreSQL, in one TypeScript repository.

![A walk through the app: sign in with one click, add a task and drag it to another column, break a task down with AI, add a column, work with a teammate live](docs/images/demo.gif)

[Try the demo](https://kanban.x10w1hqvjn1e6.eu-north-1.cs.amazonlightsail.com) (one click, no sign-up) · [Demo as MP4](docs/images/demo.mp4) · [Screenshots](docs/images/) · [Docs](#docs)

## What it does

- **Boards:** columns and tasks with a priority, an assignee and a due date. Cards move by pointer or by keyboard (a "Move to" menu on each card), and columns can be added, renamed and removed. A column that still holds tasks cannot be deleted.
- **Live updates:** a teammate's change appears on your board without a reload, and you see who else is viewing.
- **Teams:** invite people to a board as owner, admin or member. The API enforces what each role may do, and the UI hides what the API would refuse. Members can be invited, removed, can leave, and ownership can be transferred. Every board has an activity log.
- **AI:** describe a goal and review the drafted tasks before anything is saved, break one task into subtasks, or summarise a board's progress. Each person has 30 AI calls a day, and the service 300 (defaults).
- **Around the boards:** a dashboard, My tasks, a calendar of due dates, a team page and a command menu (Ctrl K).
- **Everywhere:** light and dark themes, a layout that fits a phone, and keyboard access throughout.
- **Accounts:** email and password sign-up and sign-in, with Google sign-in when it is configured. Passwords are at least 10 characters and are checked against a public breach list.

## How it is built

**Stack.** Web: React 19, Vite, react-router, TanStack Query, Tailwind and shadcn. API: NestJS, Prisma, PostgreSQL, better-auth, Socket.IO, OpenAPI. Quality: Vitest, Testcontainers, Playwright, axe, Lighthouse, GitHub Actions. A pnpm workspace built with Turborepo, on Node 24.

**Modules.** The API is one NestJS application split into modules (`board`, `column`, `task`, `activity`, `ai`, `health`) that call each other through services; one PostgreSQL database, one container image that serves the API and the built web app. The web app is organised by feature (`boards`, `tasks`, `ai`, `workspace`, `landing`) with one-way imports between them. Shared code sits in packages:

| Path                  | What it holds                                           |
| --------------------- | ------------------------------------------------------- |
| `apps/web`            | The single-page app                                     |
| `apps/backend`        | The API                                                 |
| `packages/ui`         | shadcn components, blocks, theme                        |
| `packages/api-client` | Typed client generated from the API's OpenAPI document  |
| `packages/shared`     | Response contracts, board roles and permissions, limits |

**One contract.** Every response has a zod schema in `packages/shared`. The OpenAPI document ([docs/openapi.json](docs/openapi.json)) and the typed client are generated from them, and CI regenerates both and fails on a diff. The web app calls the API only through that client.

**Realtime.** A board is a Socket.IO room. A moved card patches the mover's cache at once and reaches everyone else as a `task:moved` event; a failed move rolls back. Cursor and presence events travel the same socket. The API checks every connected session every 30 seconds and drops the ones that have ended.

**Auth.** better-auth with a first-party session cookie (the API serves the web app from the same address). A session ends after 2 idle days and a person has at most 5. Sign-up and sign-in have their own rate limits on top of a global 120 requests a minute. A Cloudflare Turnstile bot check on sign-up is available and off unless keyed.

**AI.** Task ideas, task breakdown and board summary are each one call to Gemini with a schema for the answer. The model returns a draft; the web app previews it and the person saves what they want. The answer is validated before it leaves the server, a call has a 30 second limit, each route allows 10 requests a minute, and overdue marks are computed in code, not by the model.

**Tests.** 106 backend unit tests and 264 web unit tests pass (counted by running `vitest` in each app). On top of them: API tests on a real PostgreSQL (17 files in `apps/backend/test/e2e`) and Playwright browser tests (11 files in `apps/web/e2e`) in Chromium, Firefox, WebKit and a phone-sized Chromium. The signed-in specs and the axe scan run in Chromium only. The strategy is in [decision 21](docs/decisions.md#21-test-strategy-what-each-layer-covers).

**Bundle budget.** `pnpm bundle:check` fails the build when the entry script passes 190 KB gzip or any other chunk passes 60 KB gzip. Every page is its own chunk.

**Lighthouse.** CI fails below these scores on the landing and sign-in pages: accessibility 0.95, best practices 0.9, SEO 0.9, performance 0.7 ([lighthouserc.json](lighthouserc.json)). Measured scores are not recorded in the docs.

**Accessibility.** The target is WCAG 2.2 level AA. axe scans every public and signed-in page in light and dark themes, target size and reflow at 320 px are tested, and the palette's contrast is computed from the theme. Drag and drop has a keyboard alternative. No one has yet tried it with a real screen reader. To report a barrier, open an issue on the repository.

**Security headers.** helmet on every response: a content security policy (scripts, requests and pictures from this origin only, plus Turnstile and the avatar hosts), no framing (`frame-ancestors 'none'`, `X-Frame-Options: DENY`), HTTPS only and no content sniffing. API answers carry `Cache-Control: no-store`, and request bodies over 100 kB are refused.

**CI.** On every change: lint, Prettier, `docs:check`, types, unit tests, build, the committed API contract, migrations (a clean deploy, no drift from `schema.prisma`), browser tests, Lighthouse with the bundle budget, and a commit-message check. Separate workflows run dependency audit, licence check, dependency review, CodeQL, Trivy, gitleaks and an accessibility scan, and a scheduled uptime check. Actions are pinned. The repository rules are in `.github/rulesets/main.json`.

## Decisions

The reasons for the larger choices are in [docs/decisions.md](docs/decisions.md) (22 records). A few:

- **One container, one address:** the API serves the web app, so the session cookie is first-party and there is no cross-origin traffic ([1](docs/decisions.md#1-where-it-runs), [15](docs/decisions.md#15-a-modular-monolith-one-api-one-database-one-container)).
- **A single-page app and NestJS, not Next.js:** the live board needs a long-lived socket server and an explicit typed contract ([16](docs/decisions.md#16-the-web-app-is-a-single-page-app-and-the-api-is-nestjs-not-nextjs)).
- **The contract is declared once:** zod schemas generate the OpenAPI document and the client, and a test fails when a route lacks a declared answer ([6](docs/decisions.md#6-the-api-contract-is-declared-once-and-typed-end-to-end)).
- **AI output is a draft:** validated, limited and previewed, and nothing is saved by the model ([7](docs/decisions.md#7-ai-output-is-a-draft-validated-limited-and-previewed), [20](docs/decisions.md#20-the-model-features-are-single-calls-that-return-a-draft)).
- **A session that ends is noticed everywhere:** a 401 clears the cache, and the socket sweep drops ended sessions ([9](docs/decisions.md#9-a-session-that-ends-is-noticed-everywhere-it-was-in-use)).
- **Accessibility is checked at four levels:** lint, component axe, page axe in both themes, and Lighthouse ([8](docs/decisions.md#8-accessibility-is-checked-at-four-levels)).
- **One instance:** rate limits, AI counters and socket rooms live in process memory, so the service runs once ([18](docs/decisions.md#18-the-service-runs-as-one-instance)).
- **Prisma with hand-written SQL migrations,** each read before it is merged ([17](docs/decisions.md#17-prisma-not-drizzle-with-migrations-written-as-sql)).

What it does not do, each with the point at which it would, is in [docs/known-limitations.md](docs/known-limitations.md).

## Run it

Needs Node 24, pnpm and Docker.

To try it with a demo board already filled, one command after `pnpm install`:

```sh
pnpm demo
```

It starts the database, migrates, loads the demo people and board, and runs both apps until Ctrl+C. The sign-in page at http://localhost:3100/sign-in then has one button each for an owner, an admin and a member. `pnpm db:down` stops the database. It creates `apps/backend/.env` from the example only when there is none.

To develop, step by step:

```sh
pnpm install
cp apps/backend/.env.example apps/backend/.env
cp apps/web/.env.example apps/web/.env
pnpm db:up
pnpm db:deploy
pnpm dev
```

The web app runs on http://localhost:3100 and the API on http://localhost:3001 (its docs at `/docs`).

| Command             | What it does                                      |
| ------------------- | ------------------------------------------------- |
| `pnpm dev`          | Run every app in watch mode                       |
| `pnpm lint`         | Lint                                              |
| `pnpm check-types`  | Type-check                                        |
| `pnpm test`         | Unit tests                                        |
| `pnpm build`        | Build everything                                  |
| `pnpm api:generate` | Rebuild the OpenAPI document and the typed client |
| `pnpm docs:check`   | Check that the architecture map is complete       |

## Deploy it

One container on AWS Lightsail runs the API and the built web app, with the database on Neon. The image is `apps/backend/Dockerfile`; it applies the migrations when it starts. The variables, the first-time setup, each release, rolling back and resetting the demo are in [docs/deploying.md](docs/deploying.md).

## Docs

| Read this                                              | When you want to know                                   |
| ------------------------------------------------------ | ------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md)           | What the pieces are, how they connect and where to look |
| [docs/decisions.md](docs/decisions.md)                 | Why a larger choice was made and what it costs          |
| [docs/deploying.md](docs/deploying.md)                 | How it is put live and how to roll back                 |
| [docs/known-limitations.md](docs/known-limitations.md) | What it deliberately does not do yet                    |
| [docs/openapi.json](docs/openapi.json)                 | The API's description, generated                        |
| [CHANGELOG.md](CHANGELOG.md)                           | What changed in each release                            |
| [CONTRIBUTING.md](CONTRIBUTING.md)                     | The workflow, commit rules and repository settings      |
| [AGENTS.md](AGENTS.md)                                 | The rules that are easy to break                        |
| [docs/README.md](docs/README.md)                       | The index of the docs, and how to re-record the demo    |

Each app and package has its own README with its scripts and structure: [apps/backend](apps/backend/README.md), [apps/web](apps/web/README.md), [packages/ui](packages/ui/README.md), [packages/shared](packages/shared/README.md), [packages/api-client](packages/api-client/README.md).
