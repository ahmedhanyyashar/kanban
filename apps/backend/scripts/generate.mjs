// Runs `prisma generate` for one caller at a time. Two turbo runs started together (for example a
// build and a test) each run the generate task, and the generator fails when two of them write the
// same folder at once: the later one waits here for the first to finish, then generates again.
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, statSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const lock = new URL("../node_modules/.cache/generate.lock", import.meta.url);
const STALE_MS = 120_000;

mkdirSync(new URL("../node_modules/.cache/", import.meta.url), {
  recursive: true,
});

async function acquire() {
  for (;;) {
    try {
      mkdirSync(lock);
      return;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      try {
        if (Date.now() - statSync(lock).mtimeMs > STALE_MS) {
          rmSync(lock, { recursive: true, force: true });
        }
      } catch {
        // the holder released it between the two calls: try again
      }
      await sleep(200);
    }
  }
}

await acquire();
try {
  const run = spawnSync("prisma", ["generate"], {
    stdio: "inherit",
    shell: true,
  });
  process.exitCode = run.status ?? 1;
} finally {
  rmSync(lock, { recursive: true, force: true });
}
