# Design decisions

Short records of the choices that shaped the code: what was chosen, why, and what it costs. Newest decisions go at the bottom.

## Index

1. [Where it runs](#1-where-it-runs)
2. [TypeScript and ESLint are held back](#2-typescript-and-eslint-are-held-back)
3. [Browsers and screens under test](#3-browsers-and-screens-under-test)
4. [Review and quality gates from the first pull request](#4-review-and-quality-gates-from-the-first-pull-request)
5. [The codebase is documented in the repository](#5-the-codebase-is-documented-in-the-repository)
6. [The API contract is declared once and typed end to end](#6-the-api-contract-is-declared-once-and-typed-end-to-end)
7. [AI output is a draft: validated, limited and previewed](#7-ai-output-is-a-draft-validated-limited-and-previewed)
8. [Accessibility is checked at four levels](#8-accessibility-is-checked-at-four-levels)
9. [A session that ends is noticed everywhere it was in use](#9-a-session-that-ends-is-noticed-everywhere-it-was-in-use)
10. [Errors use the product's own envelope; answers are not cached and bodies are bounded](#10-errors-use-the-products-own-envelope-answers-are-not-cached-and-bodies-are-bounded)
11. [A new password is checked against a public breach list, failing open](#11-a-new-password-is-checked-against-a-public-breach-list-failing-open)
12. [Sign-up has a bot check by Cloudflare Turnstile, off unless keyed](#12-sign-up-has-a-bot-check-by-cloudflare-turnstile-off-unless-keyed)
13. [A session ends after 2 idle days, and a person has at most 5 sessions](#13-a-session-ends-after-2-idle-days-and-a-person-has-at-most-5-sessions)
14. [Every page renders in the browser; with scripts off a message says so](#14-every-page-renders-in-the-browser-with-scripts-off-a-message-says-so)
15. [A modular monolith: one API, one database, one container](#15-a-modular-monolith-one-api-one-database-one-container)
16. [The web app is a single-page app and the API is NestJS, not Next.js](#16-the-web-app-is-a-single-page-app-and-the-api-is-nestjs-not-nextjs)
17. [Prisma, not Drizzle, with migrations written as SQL](#17-prisma-not-drizzle-with-migrations-written-as-sql)
18. [The service runs as one instance](#18-the-service-runs-as-one-instance)
19. [Smaller deviations from the stack defaults](#19-smaller-deviations-from-the-stack-defaults)
20. [The model features are single calls that return a draft](#20-the-model-features-are-single-calls-that-return-a-draft)
21. [Test strategy: what each layer covers](#21-test-strategy-what-each-layer-covers)
22. [Backend modules reach each other only through services](#22-backend-modules-reach-each-other-only-through-services)

## 1. Where it runs

One container service on AWS Lightsail runs the API, which also serves the built web app; the database is on Neon.

- **Why:** one address means the session cookie is first-party and there is no cross-origin traffic, and the project has no domain. Lightsail gives a container an HTTPS address for a flat few dollars a month; Neon is free and does not expire.
- **Alternatives:** the web app on a static host and the API elsewhere (the cookie is then third-party and Safari and Firefox block it, which needs a shared domain to fix); Render or Cloudflare (a card or a paid plan is needed to run a container); App Runner (no documented websocket support, and the live updates need one).
- **Consequences:** the web and the API deploy together, there is no CDN, and a release is pushed by hand (a deploy from CI is a later step).

## 2. TypeScript and ESLint are held back

`typescript-eslint` supports TypeScript below 6.1 only, so the compiler is held at `~6.0.3`. The React, import and accessibility lint plugins support ESLint up to 9, so ESLint is held at `~9.39`. Both move when the plugins do. Three peer warnings remain (`nestjs-zod` and `@nestjs/swagger` ask for older Nest majors, `openapi-typescript` for TypeScript 5); they are warnings only and the code works with them.

## 3. Browsers and screens under test

End-to-end tests run on Chromium, Firefox and WebKit, and on a phone-sized Chromium, from the first test. The accessibility scan runs on Chromium only, because its findings do not depend on the engine. The signed-in specs (a board journey and every page behind the sign-in) also run on Chromium only, against the real API and a Postgres database, because they check how the screens and the API agree, not how an engine renders.

## 4. Review and quality gates from the first pull request

Lint, types, unit tests, build, API contract, end-to-end tests, accessibility, Lighthouse and commit messages are checked on every pull request. The pull request template lists what only a person can check.

## 5. The codebase is documented in the repository

A map ([architecture.md](architecture.md), with diagrams and a codemap), the decisions, the known limitations, a README for each app and package, and `AGENTS.md`: all Markdown, changed in the pull request that changes the code. `pnpm docs:check` fails CI when an app, package, web feature or API module is missing from the map.

- **Why:** documentation in the repository is reviewed with the code, renders on GitHub and cannot be left behind by a separate system; a check keeps the one list that rots fastest, the map, complete.
- **Alternatives:** a documentation site generator (a build, a host and a second place to update); a wiki (it drifts); generated reference for the apps (the OpenAPI document already describes the API, and the apps have no public code API).
- **Consequences:** a site can be built later from the same files. Prose in the map is checked by people, not by the script.

## 6. The API contract is declared once and typed end to end

Every response has a zod schema in `@repo/shared/contracts/board`, wrapped in the success envelope and attached to its route; the exported OpenAPI description and the generated client come from them. Dates are ISO strings, a due date is a calendar day at UTC midnight (`YYYY-MM-DD` in requests), and positions are numbers: the response interceptor turns database decimals into numbers. Board roles and `canManageMembers` live in `@repo/shared/board-role`, used by the API and the web app.

- **Why:** a route with no declared answer gives the client `unknown`, and a decimal that arrives as a string breaks arithmetic. One schema documents, types and (for requests) validates.
- **Checks:** `test/contract.test.ts` fails when a route lacks a success body or a 401; CI regenerates the description and fails on a diff.
- **Consequences:** a nullable text field needs a length limit, or the generator describes it as an array. `@repo/shared` must be built before the API runs or exports.

## 7. AI output is a draft: validated, limited and previewed

Every model call goes through `AiService`. Task suggestions are drafts: the web app shows them and the person adds what they want through the normal task routes, so what is saved is what was shown (the route can also save in one call when given a column). The answer is parsed against a schema with the exact count before it leaves the server. The person's text goes between tags and is called data, a call has a 30 second limit, and each route is limited to 10 requests a minute. Overdue marks are computed in code and written into the prompt, so the model does not judge dates. The provider's reason is logged and the person gets a general message, except for a quota, which is told as one.

- **Why:** a model call is slow, paid and not deterministic; each rule keeps one failure from becoming the product's failure.
- **Checks:** unit tests of the error mapping and the prompt with the provider stubbed; end-to-end tests of the routes with the model stubbed; the real provider by hand.
- **Consequences:** quality depends on the model, there is no quota per person or cost cap, and the model name is an alias that is tried by hand before a release.

## 8. Accessibility is checked at four levels

Lint (`jsx-a11y`) catches mistakes while typing; Vitest with axe-core checks a component's roles, names and structure in jsdom; Playwright with axe scans the real pages in light and dark and drives the keyboard; Lighthouse gates the score. The palette's contrast is tested where it is defined (`theme.contrast.spec.ts`), because a browser scan cannot reach every state or theme.

- **Why:** each level sees what the others cannot (jsdom has no layout or colour, a page scan cannot reach a closed dialog, automated tools find about a third of the issues). Keyboard and screen-reader review stays manual.
- **Conventions:** a link that looks like a button is a `ButtonLink` (a real anchor); every page has one `main` and a skip link; icon-only controls carry a name; motion follows the visitor's reduce-motion setting; drag and drop works from the keyboard and announces names, not ids.
- **Consequences:** a theme change that breaks a contrast pair fails a unit test; the board's keyboard drag is tested only in the browser (`apps/web/e2e/keyboard-drag.spec.ts`), since jsdom has no layout.

## 9. A session that ends is noticed everywhere it was in use

- **Decision:** one refusal for a missing session (a 401 on any API call) asks the session store to look again, and the layout around signed-in pages then clears the cached data and sends the person to sign in. The API socket checks every connected session every 30 seconds and drops the ones that ended; the browser looks at its session when the server drops it.
- **Why:** a session can end where no open tab hears of it (another device, expiry, a revoke). Without this the tab kept showing a board, toasted "Unauthorized", and kept receiving that board's live updates; and cached data stayed in memory for the next person to sign in on the tab.
- **Checks:** `board.gateway.spec.ts` (the sweep), `api-client.spec.ts` (the 401 path) and a Playwright test that ends the session over the API while the tab stays open.

## 10. Errors use the product's own envelope; answers are not cached and bodies are bounded

- **Decision:** a failed request answers `{ success: false, error: { code, message, timestamp, path, issues? } }` (declared in `@repo/shared/contracts/api-error`) rather than Problem Details (RFC 9457). A request body larger than 100 kB is refused with 413 in the same envelope. Every API answer carries `Cache-Control: no-store`, and text answers over 1 kB are compressed when the client accepts it.
- **Why:** the success answers already use an envelope, so the client reads one shape for both and one schema covers them; the product has no third-party API consumers who would expect Problem Details, and the code string is what the client branches on. A shared cache must not keep an answer made for one person, and the largest legitimate body (a board title, a task) is far below the limit.
- **Alternatives:** Problem Details (a media type and a field set the client does not use, and a second shape next to the success envelope); the framework's unwritten default body limit (it holds, but nothing recorded or tested it).
- **Consequences:** an outside consumer that expects `application/problem+json` needs a mapping. The error code list is the one in the filter. The web app's files keep their own cache rules.

## 11. A new password is checked against a public breach list, failing open

- **Decision:** at sign-up and password change the API asks the range API of Have I Been Pwned whether the password's SHA-1 hash is listed, sending only the first five characters of the hash; a listed password is refused with a 400. If the service is unreachable, slow (3 seconds) or answers badly, the password is accepted. `BREACHED_PASSWORD_CHECK=off` turns it off.
- **Why:** the range API keeps the password and its full hash on the server; and a down third party must not stop sign-ups, which the length rule and the sign-up rate limit still guard.
- **Checks:** `breached-password.spec.ts` with a stubbed client (listed, unlisted, padded entry, error, unreachable); end-to-end specs set the check off so they do not call out.

## 12. Sign-up has a bot check by Cloudflare Turnstile, off unless keyed

- **Decision:** when `TURNSTILE_SECRET_KEY` is set the API verifies a Turnstile token on `/sign-up/email` (the library's captcha plugin) and answers 400 without a token and 403 with a rejected one. Unset, the check is off.
- **Why:** open sign-up is the cheap path to junk accounts; Turnstile is free and has no puzzle for most people; a key read from the environment keeps the secret out of the repository and local runs and tests need no account.
- **Checks:** `auth.spec.ts` runs the plugin against a stub verify endpoint (no token, bad token, good token, no key set).
- **Consequences:** the web form sends no token, so the key stays unset.

## 13. A session ends after 2 idle days, and a person has at most 5 sessions

- **Decision:** the session lasts 2 days from its last use (renewed at most once an hour) instead of 7 days renewed daily, and creating a sixth live session for one person ends their least recently used one. Both live in `session-policy.ts` and the server's session config.
- **Why:** a forgotten browser stops being a way in after 2 days, and a stolen session cannot pile up beside the owner's; 5 covers a person's usual devices.
- **Checks:** `session-policy.spec.ts` (expired ones go, the oldest beyond the cap go, nothing goes when there is room).
- **Consequences:** no absolute lifetime for a session in constant use; the person on an ended session meets the sign-in page.

## 14. Every page renders in the browser; with scripts off a message says so

- **Decision:** all routes, the landing page included, are rendered by the single-page app in the browser; each page is its own chunk, loaded when its address is opened (`router.tsx`). With JavaScript off, `index.html` shows a `noscript` message naming the need instead of a blank page.
- **Why:** the app is behind a sign-in apart from the landing, sign-in and sign-up pages, so there is nothing to index but those three; a server or build-time render for them would add a second runtime for little gain. Search engines that run scripts read the landing page, and its title and description sit in `index.html`.
- **Alternatives:** prerendering the landing page at build time (revisit if the landing page needs to be found by crawlers that do not run scripts).
- **Checks:** a Playwright test with JavaScript off reads the message; a script fails the build when the bundle or a chunk passes its budget.

## 15. A modular monolith: one API, one database, one container

- **Decision:** the API is one NestJS application split into modules (`apps/backend/src/modules`), each with its controller, service and request schemas. There is one PostgreSQL database and one container image that serves the API and the built web app. Modules call each other through their services for behaviour. Where a rule needs one row or one write in the same transaction, a service uses Prisma directly on another module's table, since a service call would add a method for one query and could not join the transaction. These cross-module accesses exist: the task service reads columns and board membership (a column belongs to the board, an assignee is a member); the AI service reads the board it summarises; the board service reads the user to invite by email, creates the default columns with a new board, and clears a removed member's task assignments.
- **Why:** the team is one person and the load is a few boards; a split into services would add network calls, versioning and deploys for no gain. Modules keep the seams, so one can move out later.
- **Alternatives:** separate services for the live updates and for the AI calls (a second deploy and a shared session for no measured need); a serverless API (the live updates need a long-lived socket).
- **Where state lives:** everything durable, sessions included, is in PostgreSQL. The browser holds the session cookie and a query cache that can be thrown away. Three things live in the memory of the API process and reset on restart: the rate-limit counters, the daily AI counters and the socket rooms with their presence. That is why the service runs as one instance ([decision 18](#18-the-service-runs-as-one-instance); [known limitations](known-limitations.md)).
- **No multi-tenancy:** there are no organisations or workspaces. A board belongs to the person who made it and is shared by invitation, and access is checked per board and role. An organisation layer is added when a group needs to own boards, not before.
- **Consequences:** one deploy and one place to look; a heavy module can slow the others; the schema is shared by all modules.

## 16. The web app is a single-page app and the API is NestJS, not Next.js

- **Decision:** the web app is a React single-page app built with Vite and served by the API; the API is a separate NestJS application. The stack default is a Next.js full-stack app.
- **Why:** the live board needs a long-lived socket server, which a Next.js deployment on a container host does not give without a custom server; the API also has to serve a typed contract to the web app from one declaration ([decision 6](#6-the-api-contract-is-declared-once-and-typed-end-to-end)), and a separate API keeps that contract explicit. The pages sit behind a sign-in, so server rendering has little to offer ([decision 14](#14-every-page-renders-in-the-browser-with-scripts-off-a-message-says-so)).
- **Alternatives:** Next.js with route handlers (one runtime, but the socket and the contract would be workarounds); a Next.js front end over the NestJS API (two runtimes to deploy for one address).
- **Consequences:** no server rendering; the web app and the API deploy together; the contract is generated, not shared by importing types across a framework.

## 17. Prisma, not Drizzle, with migrations written as SQL

- **Decision:** the database is reached through Prisma. The migrations in `apps/backend/prisma/migrations` are SQL files written and reviewed by hand, applied with `prisma migrate deploy` when the container starts. The stack default is Drizzle with generated migrations.
- **Why:** the auth library's database adapter and the generated client types are first-class for Prisma, and the schema file is one readable place for the model. A migration that changes data or a closed set needs statements a generator does not write, so each is written and read before it is merged.
- **Alternatives:** Drizzle (closer to SQL, but its adapter for the auth library was less used); generated migrations only (they miss data steps and constraint names).
- **Consequences:** a schema change needs a hand-written migration and a check that it matches `schema.prisma`; the Prisma client is generated on install.

## 18. The service runs as one instance

- **Decision:** the API runs as exactly one instance, so rate-limit counters, the daily AI counters and the socket rooms stay in process memory.
- **Why:** the load is small, and shared counters and a socket adapter would need a second store (Redis) for no present benefit.
- **Revisit when:** a second instance is needed for load or for a zero-downtime release. Then the counters move to the database or a shared store, and the socket server gets an adapter.
- **Consequences:** a release restarts the service and resets the counters; live connections reconnect by themselves.

## 19. Smaller deviations from the stack defaults

Each is a choice with the default as the other candidate.

- **Two-way Socket.IO, not server-sent events.** The board sends cursor and presence events from the browser as well as receiving updates, which server-sent events cannot carry. Cost: a socket server and its own session check ([decision 9](#9-a-session-that-ends-is-noticed-everywhere-it-was-in-use)).
- **Controller and service, not four layers.** A module has a controller (routes) and a service (rules and database calls). A repository layer would wrap Prisma, which is already the repository. Revisit when one service grows past what one person can read.
- **Rate counters in the process, not in PostgreSQL.** The throttler keeps its counts in memory (`rate-limit.module.ts`), which costs no query per request. Cost: counts reset on restart and are per instance ([decision 18](#18-the-service-runs-as-one-instance)).
- **Dependabot, not Renovate.** The repository is on GitHub, where Dependabot needs no extra app or token (`.github/dependabot.yml`). Cost: fewer grouping options.
- **Hand-written SQL migrations, not generated ones.** See [decision 17](#17-prisma-not-drizzle-with-migrations-written-as-sql).

## 20. The model features are single calls that return a draft

- **Decision:** the three AI features (task ideas, task breakdown, board summary) each make one call to the model with a schema for the answer (`generateText` with a structured output in `AiService`). There are no tools, no loops and no agent. The model proposes and a person decides. Task ideas and breakdowns come back as drafts that the web app previews; nothing is saved by the model. The summary is only text shown to the person. The route can save the drafts in one call when the person passes a column, which is still the person's request.
- **Why plain calls and not code or a workflow:** the work is language (turn a goal into tasks, read a board and say what matters), which code cannot do, and it has one step, so a workflow of several calls would add cost and failure points without better answers. Dates are the part code does better, so overdue marks are computed in code and written into the prompt.
- **Knowledge:** the whole board (its columns, tasks, assignees and due dates) is put in the prompt on each call. There is no search, no embedding and no stored memory. A board is small enough to fit; a board that outgrows the model's window is a limit ([known limitations](known-limitations.md)).
- **Alternatives:** a tool-using agent that reads and writes the board (more power, and a path for a wrong action to reach saved data); a nightly workflow that writes summaries (a second system for a feature opened on demand).
- **Consequences:** quality depends on one provider; the output rules are in [decision 7](#7-ai-output-is-a-draft-validated-limited-and-previewed).

## 21. Test strategy: what each layer covers

- **Decision:** four layers, each with a job.
  - **Unit tests** (`*.spec.ts` beside the code, Vitest; the backend config `vitest.config.mts` also takes `apps/backend/test/*.test.ts`): rules, pure functions, hooks and components, with the database and the model provider stubbed. `health.test.ts` boots the whole app with the database ping stubbed and checks the health routes, the request id and the error envelope; it runs in this config, with no database. They run in CI on every push (the `test` job); the commit hook runs only Prettier and ESLint on the staged files.
  - **API tests** (`apps/backend/test/e2e/*.e2e-spec.ts`, config `vitest.config.e2e.mts`): boot the real app against a real PostgreSQL and call the routes, to prove the routes, guards and the contract agree. They run in their own CI job.
  - **Browser tests** (`apps/web/e2e`, Playwright): a person's journeys and every signed-in page against the real API ([decision 3](#3-browsers-and-screens-under-test)), the accessibility scan ([decision 8](#8-accessibility-is-checked-at-four-levels)) and the no-script message.
  - **Build checks**: types, lint, the committed API description and the bundle budget ([decision 4](#4-review-and-quality-gates-from-the-first-pull-request)). `apps/backend/test/contract.test.ts` belongs here: it reads the committed `docs/openapi.json` and fails when a route has no declared answer, so it needs no app and no database and runs in the unit config.
- **One level per rule:** a rule is tested once, at the lowest level that can show it. A pure rule has a unit test, a guard or route code has an API test, and the browser layer holds only what needs a real page.
- **Release-blocking paths:** a failure in any of these stops a release.
  - Sign-up, sign-in, sign-out and the session limits (`auth.e2e-spec.ts`, `auth.spec.ts`).
  - Who may open and who may manage a board, and ids from another board refused (`boards.e2e-spec.ts`, `other-board.e2e-spec.ts`).
  - Board, column and task create, change, move and delete, with the codes of each answer (`boards.e2e-spec.ts`, `journey.spec.ts`, `screen-states.spec.ts`).
  - Migrations: the lint, a clean deploy, no drift from `schema.prisma`, and the run-time database role that cannot change the schema (`runtime-role.e2e-spec.ts`, the migrations job).
  - Error and empty states on every signed-in page (`errors.e2e-spec.ts`, `signed-in.spec.ts`, `screen-states.spec.ts`).
  - Health and readiness (`health.test.ts`).
  - Accessibility of every signed-in page (`a11y.spec.ts`).
- **Not covered:** property tests for ordering and permissions, load and soak tests, visual regression, and a run with the network down are absent, and the real model provider is tried by hand ([known limitations](known-limitations.md)).
- **A bug fix starts with a test** that fails for the bug and passes with the fix, in the layer that sees the bug first.
- **A flaky test is not retried into a pass.** It is fixed or deleted in the same pull request that finds it. The browser run retries once in CI only so that one infrastructure hiccup does not hide a real failure; a test that passes only on retry is flaky.
- **Order:** tests must not depend on each other. Run `pnpm --filter backend exec vitest run --sequence.shuffle` and the same for `web` before changing shared test setup; a failure that appears only in a random order is a test that leaks state.
- **Consequences:** the cost of a run grows with the browser layer, which is why it runs in CI and on request, not on each commit.

## 22. Backend modules reach each other only through services

- **Decision:** a backend module reads and writes the tables it owns and nothing else. When it needs another module's data it calls that module's service, which exposes narrow methods such as "does this column exist" or "how many tasks does it hold". The activity module already works this way. Today the column, task and board services also read each other's tables inside a transaction (`tx.task`, `tx.column`), and some import the board gateway and guard directly; these are known and are to be removed in a separate change, not by the next feature.
- **Why:** the owning module can then change its table and its rules in one place, and a test of a module needs only that module's service. The cost of leaving it is that a column or task rule has two homes.
- **Alternatives:** one shared repository for every table (a single place to look, and no ownership); leaving reads open and writes closed (the rule is hard to state and to check).
- **Consequences:** until this is changed, a change to the column, task or board tables is checked in all three services. New code follows the rule and does not add cross-table access.
