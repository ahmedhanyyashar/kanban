# Documentation

| Read this                                    | When you want to know                                                  |
| -------------------------------------------- | ---------------------------------------------------------------------- |
| [architecture.md](architecture.md)           | What the pieces are, how they connect and where to look (the map)      |
| [deploying.md](deploying.md)                 | How it is put live, the variables it needs and how to roll back        |
| [decisions.md](decisions.md)                 | Why a larger choice was made, what it costs and what was not chosen    |
| [accessibility.md](accessibility.md)         | What was checked for accessibility, the target and the known gaps      |
| [known-limitations.md](known-limitations.md) | What the project deliberately does not do yet                          |
| [openapi.json](openapi.json)                 | The API's description, generated; the running API serves it at `/docs` |
| [../CONTRIBUTING.md](../CONTRIBUTING.md)     | The workflow, the commit rules and the repository settings             |
| [../AGENTS.md](../AGENTS.md)                 | The rules that are easy to break, for people and tools                 |

Each app and package has its own README with its scripts and structure: [`apps/backend`](../apps/backend/README.md), [`apps/web`](../apps/web/README.md), [`packages/ui`](../packages/ui/README.md), [`packages/shared`](../packages/shared/README.md) and [`packages/api-client`](../packages/api-client/README.md).

The documents are Markdown in the repository, so they change in the pull request that changes the code.

**Re-recording the demo.** Build the web app with `pnpm --filter web build:e2e`, start the API and `vite preview` as the browser tests do, then run `pnpm demo:record <file.webm>` (one journey of about 100 seconds, no text on screen); set `DEMO_API` and `DEMO_WEB` when they are not on 3001 and 3100. Turn the recording into the files in `docs/images/` with `node <tools>/bin/tools.js video <file.webm> --gif-width 720 --fps 8 --at 3 --out docs/images --name demo` (the GIF must stay under 5 MB: make it from the first 45 seconds of the recording, cut with ffmpeg, and keep the MP4 whole). `pnpm exec node scripts/showcase.mjs` retakes the three screenshots.
