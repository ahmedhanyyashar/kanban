# backend

NestJS API with structured logging (`nestjs-pino`), OpenTelemetry tracing, Swagger docs (`/docs`), Zod-validated config (`src/env.ts`), sign-in with better-auth, rate limiting, health probes and PostgreSQL through Prisma 7.

## Scripts

| Command                             | What it does                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| `pnpm --filter backend dev`         | Run in watch mode                                                                      |
| `pnpm --filter backend build`       | Compile to `dist/`                                                                     |
| `pnpm --filter backend start`       | Run the compiled app                                                                   |
| `pnpm --filter backend test`        | Unit and integration tests (Vitest)                                                    |
| `pnpm --filter backend test:e2e`    | End-to-end tests against a throwaway Postgres (Testcontainers; Docker must be running) |
| `pnpm --filter backend check-types` | Type-check                                                                             |
| `pnpm --filter backend lint`        | Lint                                                                                   |

## Environment

Declared and validated in `src/env.ts`; the app exits at startup with a clear error if a required variable is missing. See `.env.example`, which a test keeps in step with the schema. A `.env` file next to `package.json` (copy the example) is read at start when it exists and never overrides what the environment already sets; a deployed process gets its values from the platform. `OTEL_EXPORTER_OTLP_ENDPOINT` is where traces are sent; unset disables export.

## Structure

- `src/modules/`: one directory per business concern: controller, service, module and DTOs.
- `src/lib/`: cross-cutting wiring (logging, error filter, response envelope, request ids, shutdown, rate limits). No business logic.
- `test/`: tests that boot the app.

## Responses

Every response is `{ success: true, data }`, or `{ success: false, error: { code, message, timestamp, path } }`. Every response carries an `x-request-id` header: the one the caller sent, or a new one.

## Database

The schema is `prisma/schema.prisma`; the client is generated into `src/generated` (not committed) by `pnpm install` (a `postinstall` runs `prisma generate`, so a fresh clone can run `test`, `lint`, `check-types` and `dev` at once) and again by the `generate` task that turbo runs before `build`, `dev`, `lint`, `check-types` and `test`; run `pnpm turbo run generate --filter=backend` after a schema change; one turbo run at a time per checkout. Prisma 7 needs a driver adapter, which `PrismaService` provides. The end-to-end setup applies the committed migrations to a new database and fails when they do not produce the schema, so a schema change without its migration is caught. The only input is `DATABASE_URL`, a connection string for any PostgreSQL: the one in `compose.yaml` locally, a hosted one in production.

## Sign-in

better-auth keeps accounts and sessions in the four auth tables (`prisma/migrations/0001_init`). Email and password work always; Google sign-in turns on when both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. Every route needs a session unless it says `@AllowAnonymous()`. The session cookie belongs to the API's own host, which in production also serves the web app. Sign-in and sign-up are limited to 5 requests a minute per address, in every environment. `pnpm auth:seed` creates an account per role (`<role>@example.com`) and, outside production, six people with a sample board; running it again changes nothing. the password is `SEED_PASSWORD`, which outside production defaults to `password1234`.

## Boards and access

Every route under `/boards/:boardId` passes `BoardAccessGuard`: 400 for a malformed id, 404 for a board that does not exist, 403 for someone who is not on it. A person is `owner`, `admin` or `member` (`@repo/shared/board-role`); owners and admins manage members, and only the owner deletes the board. Adding and removing members is recorded in the activity feed, and a removed person is dropped from the board's live room.

## AI

Three routes under `/boards/:boardId/ai`: draft tasks from a goal, break a task into subtasks, and summarize a board. The model is Gemini through the AI SDK; `LLM_API_KEY` turns it on (without it the routes answer 503 "AI is not configured") and `LLM_MODEL` names the model, `gemini-flash-latest` by default. Answers are parsed against a schema before they leave the server, a call is limited to 30 seconds, and each route to 10 requests a minute. The provider's reason is logged; the person gets a general message, except for a quota. See decision 7.

## Realtime

Socket.IO on the same port. A connection is authenticated with the session cookie, a person joins a board's room only if they are on the board, and services emit events (`task:created`, `board:updated` and so on) with the same payloads the REST routes answer. The API re-checks every connected socket's session every 30 seconds (`SESSION_RECHECK_MS`) and disconnects those that ended; a check that fails to run keeps the socket. Cursor events are throttled to about 30 a second per board.

## Container

`docker build -f apps/backend/Dockerfile .` from the repository root builds the image. It runs as a non-root user, serves no `/docs`, and applies the committed migrations before it starts. The security workflow scans it for known vulnerabilities on every pull request.

## Health

`GET /health/live` answers while the process is up. `GET /health/ready` also asks the database and answers 503 when it does not reply, so a platform can hold traffic back.
