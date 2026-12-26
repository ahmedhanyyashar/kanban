# Deploying

One container service on [AWS Lightsail](https://aws.amazon.com/lightsail/containers/) runs the API, which also serves the built web app, so both share one address. The database is [Neon](https://neon.com) Postgres. The image is [`apps/backend/Dockerfile`](../apps/backend/Dockerfile).

Live: https://kanban.x10w1hqvjn1e6.eu-north-1.cs.amazonlightsail.com (sign in with **Try the demo**). This address is the value of `VITE_SITE_URL`; the only other place to update is the **Try the demo** link in the README.

## Configuration

| Variable                                | Value                                                                                                                                                                   |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                          | Neon's **direct** connection string (host without `-pooler`) for the role that owns the tables; used to apply migrations at start and to serve                          |
| `MIGRATION_DATABASE_URL`                | Optional. A separate owner-role string for migrations; then `DATABASE_URL` can be a limited run-time role (`pnpm --filter backend db:runtime-role`)                     |
| `BETTER_AUTH_SECRET`                    | A random string of 32 characters or more                                                                                                                                |
| `BETTER_AUTH_URL`, `TRUSTED_ORIGINS`    | The service's public address, without a trailing slash                                                                                                                  |
| `NODE_ENV`, `TRUST_PROXY`               | `production`, `1`                                                                                                                                                       |
| `LLM_API_KEY`                           | A Google AI Studio key. Without it the AI actions answer "AI is not configured"                                                                                         |
| `LLM_MODEL`                             | Optional. Live runs `gemini-flash-lite-latest`: the default alias is often overloaded, and retired models (`gemini-2.5-*`) are refused for new keys                     |
| `VITE_DEMO_EMAIL`, `VITE_DEMO_PASSWORD` | Build arguments, not run-time variables: they add **Try the demo** to sign-in                                                                                           |
| `VITE_SITE_URL`                         | Build argument: the public address without a trailing slash, used by the canonical link, preview cards, `robots.txt` and `sitemap.xml`. Default `http://localhost:3001` |

The container applies pending migrations when it starts, with `MIGRATION_DATABASE_URL` or, when that is unset, `DATABASE_URL`, which is why the direct connection is required. Live runs one owner role. Run-time variables are listed in the service's deployment; the demo arguments and `VITE_SITE_URL` are baked into the web build.

## First time

Needs the AWS CLI (logged in, in the region the account allows), the Lightsail plugin `lightsailctl` for pushing images, Docker, and the Neon CLI (`pnpm dlx neonctl`).

1. **Database.** `neonctl projects create --name kanban --region-id aws-eu-central-1`, then `neonctl connection-string --project-id <id>` (the direct string; drop `channel_binding=require`). Apply the demo data with `DATABASE_URL=<string> pnpm auth:seed`. Give the service that string as `DATABASE_URL`.
2. **Service.** `aws lightsail create-container-service --service-name kanban --power nano --scale 1`. Its `url` is the public address.
3. **Image and deploy.** Build and push the image as `pnpm deploy:live` does (see _Each release_), then create the first deployment with `aws lightsail create-container-service-deployment --service-name kanban --containers file://containers.json --public-endpoint file://endpoint.json`, with `BETTER_AUTH_URL` and `TRUSTED_ORIGINS` set to the address from step 2. `containers.json` names the image (the reference the push prints, for example `:kanban.app.1`), its environment and port; `endpoint.json` names the container, port `3001` and the health check `/health/live`:

   ```json
   {
     "app": {
       "image": ":kanban.app.1",
       "environment": {
         "NODE_ENV": "production",
         "TRUST_PROXY": "1",
         "DATABASE_URL": "…",
         "BETTER_AUTH_SECRET": "…",
         "BETTER_AUTH_URL": "…",
         "TRUSTED_ORIGINS": "…"
       },
       "ports": { "3001": "HTTP" }
     }
   }
   ```

   ```json
   {
     "containerName": "app",
     "containerPort": 3001,
     "healthCheck": { "path": "/health/live" }
   }
   ```

   Keep both files out of the repository: they hold secrets.

4. **Check.** `/health/ready` answers `ok` once the database is reachable. Sign in with **Try the demo**, open the board, move a task.

## Each release

```sh
pnpm deploy:live
```

The script builds the image with the demo arguments and the service address as `VITE_SITE_URL`, pushes it, and creates a deployment that copies the current one (containers, environment, ports and public endpoint) with only the image changed. It then waits up to 10 minutes for the service to be `RUNNING` and checks that `/health/ready` answers `ok` and that `/` returns the web app. The environment values only pass through a temporary file that is deleted afterwards; the script never prints them. If an earlier deployment is still activating, it waits for it (up to 10 minutes) before creating the new one, and when creation fails it prints the first line of the error only if that line holds no environment value.

It needs `aws` (logged in), `lightsailctl` and `docker` on the path, and stops with a message when one is missing. Options: `--service` (default `kanban`), `--region` (`eu-north-1`), `--container` (`app`), `--label` (`app`); `VITE_DEMO_EMAIL` and `VITE_DEMO_PASSWORD` in the environment replace the public demo values. A migration follows expand, then contract: the release that adds a column ships before the one that drops what it replaced.

## Rolling back

`pnpm deploy:live -- --list` prints the image of each earlier deployment; `pnpm deploy:live -- --image <reference>` skips the build and push and deploys that image with the same settings. A migration that has run is not undone.

## Release checklist

Run it for every release, in order, and tick each step in the pull request.

### Before the release

1. `main` is green in CI (lint, types, tests, build, security and accessibility scans).
2. The [changelog](../CHANGELOG.md) has a section for the version, and `version` in the root `package.json` matches.
3. **Fresh-clone run of the README.** In an empty folder: clone, follow _Run it locally_ in the [README](../README.md) exactly, and open the app on http://localhost:3100. Sign up, create a board, add a task. Anything that differs from the README is fixed in the README first.
4. Note the reference of the image now live (`aws lightsail get-container-service-deployments --service-name kanban`): it is the rollback target.

### Release

5. Build and push the image, and deploy it, as under [Each release](#each-release).
6. **Post-deploy smoke call.** The host probes only `/health/live`. Call the readiness route, which also reaches the database, and expect `"status":"ok"`:

   ```sh
   curl -fsS https://<service address>/health/ready
   ```

   Then press **Open the live demo** (the first button on the landing page; the links further down read **Live demo**) and move a card.

7. Tag the release (the command is in the changelog) and push the tag.

### Rollback

If step 6 fails, deploy the image noted in step 4 again (`aws lightsail create-container-service-deployment` with its reference), then repeat the readiness call. A migration that has run is not undone, which is why migrations expand before they contract.

## Cost and limits

A Nano service costs about $7 a month, charged to the AWS account (promotional credits apply; their end date and the price after them are an open fact in [known-limitations.md](known-limitations.md#open-facts), with the plan for after them and a quarterly check; the ceiling is $10 a month excluding AI). Neon's free plan has no card and no expiry, and its compute pauses when idle. **AI cost ceiling.** Every AI request counts against a per-person daily quota (`AI_DAILY_LIMIT_PER_USER`, default 30) and a daily total for the whole service (`AI_DAILY_LIMIT_TOTAL`, default 300, so at most about 9,000 model calls a month); past either the API answers 429 until the next UTC day. Set the total so that calls times the model's price per call stays inside the monthly budget, and set a billing cap on the provider key as a second stop. The counters are in memory, so a restart resets them.

**Connections.** The service holds at most 10 database connections (the pool, `POOL_MAX` in `apps/backend/src/lib/database/prisma.service.ts`) and a request waits up to 5 seconds for one. Neon's free compute allows about a hundred connections in all, migrations and the seed included, so one instance is far below it; before running several, keep instances times 10 under the ceiling shown in the Neon console. The web app gives up on a request after 15 seconds.

To stop paying, delete the service with `aws lightsail delete-container-service --service-name kanban`.

## Resetting the demo

**Try the demo** signs everyone in as one shared account, so a visitor can rename or delete its board or change its password. `DATABASE_URL=<string> pnpm --filter backend demo:reset` deletes every board the demo people own, restores their names, pictures and passwords, and applies the seed again; other people's data is not touched. Run it on a schedule (daily is enough) and after any visible vandalism. Nothing runs it automatically yet.

## Running the production image locally

```sh
pnpm db:up && pnpm db:deploy
docker build -f apps/backend/Dockerfile -t kanban .
docker run --rm -p 3001:3001 \
  -e DATABASE_URL=postgresql://postgres:postgres@host.docker.internal:5432/kanban \
  -e BETTER_AUTH_SECRET=$(openssl rand -base64 32) \
  -e BETTER_AUTH_URL=http://localhost:3001 \
  -e TRUSTED_ORIGINS=http://localhost:3001 \
  kanban
```

The web app and the API answer on http://localhost:3001.
