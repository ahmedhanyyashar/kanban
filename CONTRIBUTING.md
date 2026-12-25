# Contributing

## Workflow

1. Branch from an up-to-date `main`, named `<type>/<short-description>`, for example `feat/boards-api`.
2. Keep the change focused: one concern per pull request, with its tests and its decision record.
3. Open a pull request with the template. The required checks must pass and the branch must be up to date with `main`.
4. Pull requests are **rebase-merged**. Every commit lands on `main` exactly as written, so each one is a buildable step with a message that explains it. `main` has a linear history and only changes through pull requests.

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org), checked by commitlint in the commit hook and in CI.

```text
<type>(<optional scope>): <imperative summary, lower case, no period>
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. Put the reason in the body when it is not obvious.

CI tests only the last commit of a pull request, so check each commit before pushing: it installs, type-checks and lints on its own.

## Before pushing

```sh
pnpm lint && pnpm format:check && pnpm check-types && pnpm test && pnpm build
```

The git hooks are part of the workflow; do not bypass them with `--no-verify`.

## Code health tools

Three tools report on the code and are run by hand; none is in CI or the hooks yet. Their versions are pinned in the root `package.json`.

- `pnpm knip` lists unused files, dependencies and exports. Baseline: 4 unused files, 3 unused dependencies, 2 unused dev dependencies, 1 unlisted dependency (`scripts/record-demo.mjs` loads Playwright from `apps/web`), no unused exports and no unused exported types (the command exits with 1 while findings remain).
- `pnpm madge` lists circular imports in `apps/backend/src` (generated Prisma code excluded) and `apps/web/src`. Baseline: 0 cycles in each.
- `pnpm jscpd` lists duplicated code of 8 lines or more in the `src` folders of both apps and of `shared` and `ui`, tests excluded (`.jscpd.json`). Baseline: 2 clones, 23 duplicated lines (0.15%) in 183 files.

## Tests

What each layer covers, what is absent and the rules for a bug fix, a flaky test and test order are in [decision 21](docs/decisions.md#21-test-strategy-what-each-layer-covers). In short: unit tests run in CI on every push, not on each commit (the hook runs Prettier and ESLint on the staged files); a rule is tested once, at the lowest level that can show it; a bug fix comes with a test that failed before it, a flaky test is fixed or removed in the pull request that finds it, and `pnpm --filter backend exec vitest run --sequence.shuffle` (and the same for `web`) runs a package's unit tests in random order.

## Repository settings

The settings that live outside the code are in [`.github/settings.sh`](.github/settings.sh), and the branch rules are in [`.github/rulesets/main.json`](.github/rulesets/main.json). Run `.github/settings.sh <owner>/<repo>` after creating the repository and again after changing either file. What they enforce:

- `main` changes only through a pull request that has passed the required checks and is up to date with `main`.
- History is linear; force pushes and deleting `main` are blocked; the rules apply to administrators too.
- Only rebase merging is enabled, and branches are deleted when a pull request merges.
- Secret scanning with push protection, Dependabot alerts and private vulnerability reporting are on; workflows get a read-only token by default.
- Required signed commits are not enabled. Rebase merging rewrites commits on GitHub, which would drop the signatures.

When a pull request adds a job to a workflow, add its name to the required checks in the ruleset file in the same pull request.

## Adding a feature end to end

1. Shared rules (limits, roles, response shapes) go in `packages/shared` first, so both apps use one definition.
2. In `apps/backend/src/modules/<module>`: the DTOs, the service (the rules and database access of that module), the controller and the module file, registered in `app.module.ts`. A schema change comes with its migration.
3. Tests with it: a unit test for the service rules and an end-to-end spec in `apps/backend/test/e2e` for the route and its answer codes.
4. Run `pnpm api:generate` to rebuild `docs/openapi.json` and the typed client, and commit what it changes.
5. In `apps/web/src/features/<feature>`: `api` (typed calls), `hooks` (queries and mutations), `lib` (pure logic and its tests) and `components`; the route goes in `src/router.tsx` and its page in `src/pages`. Something two features share goes in `src/lib` or `src/components`.
6. Add the module or feature to the codemap in `docs/architecture.md`, run `pnpm docs:check`, and record a design decision in `docs/decisions.md`.
7. Run `pnpm check:changed` before each commit and the full check under "Before pushing" before pushing.

## Conventions

Rules for code, the API contract, the database and the UI are in [AGENTS.md](AGENTS.md); the reasons behind the larger choices are in [docs/decisions.md](docs/decisions.md).

## Dependency update branches

The maintainer merges or closes each Dependabot branch within one quarter (90 days). A weekly workflow fails and names any branch that is older.

## Delivering a change

Every change reaches `main` through a pull request.

- **Ruleset.** The `main` ruleset requires ten status checks (lint, check-types, test, build, api-contract, api-e2e, web-e2e, lighthouse, commits, a11y), linear history and a pull request. It has no bypass, not even for the owner.
- **Rebase merges only.** Every commit is kept and gets a new hash. After a pull request merges, rebase the next branch onto the new `main`; its checks run again on the new head. Checks restart on every force-push, so wait for green after each rebase.
- **End-to-end job.** The end-to-end job runs as four parallel legs plus an aggregate job named `web-e2e`. The aggregate job is the required check.
- **Commit messages.** The `commits` job rejects body lines over 100 characters. Hooks do not run for commits made without them, so check the message yourself.
- **Series of pull requests.** Each pull request of a series has to pass the required checks on its own. A stack cut from a history in time order leaves middle pull requests that fail: the sign-up rate limit in the end-to-end run, a stale generated API description, a commit body over 100 characters, or a package install step that needs a database address. Cut at points where each part passes, or put the enabling change first.
- **Advisories.** Newly published advisories turn Dependency audit, dependency-review and Container scan red on every pull request without any change. Fix them with dependency updates or overrides in their own pull request.
