// The local walkthrough in one command: `pnpm demo`. Starts the database, migrates, loads the demo
// board and runs the web app and the API until Ctrl+C.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { parseEnv } from "node:util";

const password = "password1234";
const domain = "example.com";

function run(command, options) {
  const { status } = spawnSync(command, {
    stdio: "inherit",
    shell: true,
    ...options,
  });
  if (status !== 0) {
    console.error(`${command} failed`);
    process.exit(1);
  }
}

// an existing .env is left as it is
const envFile = "apps/backend/.env";
if (!existsSync(envFile)) copyFileSync("apps/backend/.env.example", envFile);

// the demo accounts have a published password, so they never go into a database elsewhere
const database =
  process.env.DATABASE_URL ??
  parseEnv(readFileSync(envFile, "utf8")).DATABASE_URL;
if (new URL(database).hostname !== "localhost") {
  console.error("pnpm demo needs DATABASE_URL on localhost");
  process.exit(1);
}

// Windows lets two servers share a port, and the other one may answer
for (const port of [3001, 3100]) {
  const taken = await new Promise((resolve) => {
    const socket = connect(port, "localhost");
    socket.on("error", () => resolve(false));
    socket.on("connect", () => {
      socket.destroy();
      resolve(true);
    });
  });
  if (taken) {
    console.error(`port ${port} is in use: stop what is on it`);
    process.exit(1);
  }
}

run("pnpm db:up");
run("pnpm db:deploy");
run("pnpm build:libs");
run("pnpm exec turbo run generate --filter=backend");
run("pnpm auth:seed", {
  env: {
    ...process.env,
    SEED_PASSWORD: password,
    SEED_EMAIL_DOMAIN: domain,
  },
});
// the seed has an owner and members; the walkthrough needs an admin too
run("docker compose exec -T database psql -q -U postgres -d kanban", {
  input: `update board_member set role = 'admin'
    where role = 'member'
      and "userId" = (select id from "user" where email = 'maya@${domain}');`,
  stdio: ["pipe", "inherit", "inherit"],
});

console.log(`
App  http://localhost:3100/sign-in
API  http://localhost:3001 (its docs at /docs)

One click on the sign-in page, or by hand with the password ${password}
  owner   alex@${domain}
  admin   maya@${domain}
  member  diego@${domain}

Ctrl+C stops the app; pnpm db:down stops the database.
`);

const app = spawn("pnpm dev", {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, VITE_LOCAL_DEMO_PASSWORD: password },
});
// the app gets Ctrl+C from the terminal too; wait for it to stop
process.on("SIGINT", () => {});
app.on("exit", (code) => process.exit(code ?? 0));
