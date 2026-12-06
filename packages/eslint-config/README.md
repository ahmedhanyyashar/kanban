# @repo/eslint-config

The shared ESLint setup. Each app and package has an `eslint.config.mjs` that calls one of these functions with its own `root` and adds nothing else.

## What is in it

| Path       | What it holds                                                                        |
| ---------- | ------------------------------------------------------------------------------------ |
| `base.js`  | The rules every package gets (not exported on its own; the three below build on it)  |
| `node.js`  | `base` plus the Node settings, for scripts and plain packages                        |
| `nest.js`  | `base` plus the rules for the NestJS API (decorated classes are imported as values)  |
| `react.js` | `base` plus React, hooks and accessibility rules, for the web app and the UI package |

Use it as `import { react } from "@repo/eslint-config/react"` and call `react({ root: import.meta.dirname })`. A rule changes here, in one place, and every package follows. ESLint is held back on purpose; see [decision 2](../../docs/decisions.md#2-typescript-and-eslint-are-held-back).
