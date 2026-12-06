# Release checklist

Run it for every release, in order. Tick each step in the pull request or write the result in the run log below.

## Before the release

1. `main` is green in CI (lint, types, tests, build, security and accessibility scans).
2. The [changelog](../CHANGELOG.md) has a section for the version, and `version` in the root `package.json` matches.
3. **Fresh-clone run of the README.** In an empty folder: clone, follow _Run it locally_ in the [README](../README.md) exactly, and open the app on http://localhost:3100. Sign up, create a board, add a task. Anything that differs from the README is fixed in the README first.
4. Note the reference of the image now live (`aws lightsail get-container-service-deployments --service-name kanban`): it is the rollback target.

## Release

5. Build and push the image, and deploy it, as under _Each release_ in [deploying.md](deploying.md).
6. **Post-deploy smoke call.** The host probes only `/health/live`. Call the readiness route, which also reaches the database, and expect `"status":"ok"`:

   ```sh
   curl -fsS https://<service address>/health/ready
   ```

   Then press **Open the live demo** (the first button on the landing page; the links further down read **Live demo**) and move a card.

7. Tag the release (the command is in the changelog) and push the tag.

## Rollback

If step 6 fails, deploy the image noted in step 4 again (`aws lightsail create-container-service-deployment` with its reference), then repeat the readiness call. A migration that has run is not undone, which is why migrations expand before they contract.

To rehearse it locally (the procedure of the run log below): build the candidate and the previous image, start the candidate against the compose database, call `/health/ready`, stop it, start the previous image on the same database, and call `/health/ready` again.

## Run log

| Date       | What was run                                                                                                                                                                                                                                                                             | Result                                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-06 | Local rehearsal: built the image from the working tree (candidate) and from the commit before it (previous); started the candidate against the compose database and called `/health/ready`; stopped it, started the previous image on the same database and called `/health/ready` again | Both answered `"status":"ok"` with `prismaService: ok`. `/robots.txt` answered 200 from the candidate; `/` answers 404 to a request without `Accept: text/html`, by design. The first build failed: the image install ran `prisma generate` before the schema was copied; fixed in the Dockerfile. Not run: the post-deploy call on the live service, the fresh-clone step, the tag |
