# @repo/typescript-config

The shared `tsconfig` bases. A package extends one of them and sets only its own paths and includes.

## What is in it

| Path          | What it holds                                                        |
| ------------- | -------------------------------------------------------------------- |
| `base.json`   | The Node LTS and strictest presets, which every other file extends   |
| `node.json`   | `base` with no emit, for scripts and tooling                         |
| `nestjs.json` | `base` plus the decorator settings the NestJS API needs              |
| `react.json`  | `base` for the browser, with the DOM libraries and the JSX transform |

Use it as `"extends": "@repo/typescript-config/react.json"`. TypeScript is held back on purpose; see [decision 2](../../docs/decisions.md#2-typescript-and-eslint-are-held-back).
