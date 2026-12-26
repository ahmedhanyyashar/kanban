# Changelog

All notable changes are listed here, newest first. The format follows [Keep a Changelog](https://keepachangelog.com), and the project follows [semantic versioning](https://semver.org) as set out below.

## Version policy

- **Version numbers.** `MAJOR.MINOR.PATCH`, tagged on `main` as `vMAJOR.MINOR.PATCH`. A release is a tag on a commit that passed CI, put live by hand with [the release checklist](docs/deploying.md#release-checklist).
- **Major** for a change that breaks the HTTP API or removes a feature; **minor** for a feature; **patch** for a fix, a dependency update or a documentation change.
- **Before 1.0.0** a minor version may change the API; the changelog says so.
- **Every release** adds a section here, written from the commit messages since the last tag: Added, Changed, Fixed, Removed.
- **Rollback** is the previous image, as in [deploying.md](docs/deploying.md); a migration is not undone.

## [Unreleased]

## [0.1.0] - to be dated when tagged

First tagged release.

### Added

- Boards with columns and tasks, priorities, assignees and due dates; moving cards by pointer or keyboard.
- Live updates, presence, teams and roles, an activity log and board summaries.
- AI task drafts, subtask breakdown and board summaries, with daily limits.
- Dashboard, My tasks, calendar, team page and command menu; light and dark themes; a phone layout.
- A one-click live demo from the landing page, preview card tags, `robots.txt` and a sitemap.
- Screenshots and a short recording, retaken by `scripts/showcase.mjs`.

### Tag command

Run on `main` after the release checklist passes (not run by the build that wrote this file):

```sh
git tag -a v0.1.0 -m "Flowboard 0.1.0" && git push origin v0.1.0
```
