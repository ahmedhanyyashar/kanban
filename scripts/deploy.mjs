// Builds the image, pushes it to Lightsail and redeploys the live service with the settings
// of its current deployment. Needs aws (logged in), lightsailctl and docker on PATH.
// Usage: node scripts/deploy.mjs [--image <ref>] [--list] [--service kanban] [--region eu-north-1]
//   [--container app] [--label app]
// Environment values of the deployment are only passed through a temporary file; never printed.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";

const POLL_INTERVAL_MS = 10_000;
const TIMEOUT_MS = 10 * 60 * 1000;

export function parseImageReference(output) {
  const match = /Refer to this image as "([^"]+)"/.exec(output);
  return match ? match[1] : null;
}

// The newest deployment first, as the API returns them.
export function withNewImage(deployment, containerName, image) {
  if (!deployment?.containers?.[containerName]) {
    throw new Error(
      `The current deployment has no container "${containerName}".`,
    );
  }
  const containers = Object.fromEntries(
    Object.entries(deployment.containers).map(([name, container]) => [
      name,
      name === containerName ? { ...container, image } : { ...container },
    ]),
  );
  const result = { containers };
  if (deployment.publicEndpoint)
    result.publicEndpoint = { ...deployment.publicEndpoint };
  return result;
}

export function listImages(deployments) {
  return deployments.map((d) => ({
    version: d.version,
    state: d.state,
    images: Object.values(d.containers ?? {}).map((c) => c.image),
  }));
}

// True while Lightsail is still rolling out a deployment, which makes it refuse a second one.
export function isRollingOut(service) {
  const next = service?.nextDeployment;
  return Boolean(
    next && !["ACTIVE", "FAILED", "INACTIVE"].includes(next.state),
  );
}

// The environment values of a deployment body, to keep out of anything printed.
export function environmentValues(body) {
  return Object.values(body?.containers ?? {}).flatMap((container) =>
    Object.values(container.environment ?? {})
      .map(String)
      .filter(Boolean),
  );
}

// The first line of the error output, cut to 200 characters, or "" when it holds a secret.
export function safeDetail(stderr, secrets = []) {
  const line = String(stderr ?? "")
    .split("\n")[0]
    .trim();
  return secrets.some((secret) => line.includes(secret))
    ? ""
    : line.slice(0, 200);
}

export function parseArgs(argv, env = process.env) {
  const options = {
    service: "kanban",
    region: "eu-north-1",
    container: "app",
    label: "app",
    image: null,
    list: false,
    demoEmail: env.VITE_DEMO_EMAIL || "alex@example.com",
    demoPassword: env.VITE_DEMO_PASSWORD || "password1234",
  };
  const valued = {
    "--service": "service",
    "--region": "region",
    "--container": "container",
    "--label": "label",
    "--image": "image",
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--list") options.list = true;
    else if (valued[arg]) {
      const value = argv[++i];
      if (!value) throw new Error(`${arg} needs a value.`);
      options[valued[arg]] = value;
    } else throw new Error(`Unknown option ${arg}.`);
  }
  return options;
}

function onPath(name) {
  const extensions =
    process.platform === "win32"
      ? (process.env.PATHEXT ?? ".EXE;.CMD").split(";")
      : [""];
  return (process.env.PATH ?? "")
    .split(delimiter)
    .some(
      (dir) =>
        dir &&
        extensions.some(
          (ext) =>
            existsSync(join(dir, name + ext.toLowerCase())) ||
            existsSync(join(dir, name + ext)),
        ),
    );
}

function fail(message) {
  console.error(`deploy: ${message}`);
  process.exit(1);
}

function run(file, args, { quiet = false } = {}) {
  return execFileSync(file, args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: quiet ? ["ignore", "pipe", "pipe"] : ["ignore", "pipe", "inherit"],
  });
}

function aws(options, args, step, secrets = []) {
  try {
    return JSON.parse(
      run("aws", [...args, "--region", options.region, "--output", "json"], {
        quiet: true,
      }) || "null",
    );
  } catch (error) {
    // The output may hold environment values: the first line is shown only when it holds none.
    const detail = safeDetail(error.stderr, secrets);
    return fail(`${step} failed${detail ? `: ${detail}` : "."}`);
  }
}

function checkTools() {
  for (const tool of ["aws", "docker", "lightsailctl"]) {
    if (!onPath(tool)) fail(`${tool} is not installed or not on PATH.`);
  }
  try {
    run("aws", ["sts", "get-caller-identity"], { quiet: true });
  } catch {
    fail("aws is not logged in (aws sts get-caller-identity failed).");
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function check(url, path, headers, test) {
  try {
    const response = await fetch(url + path, { headers });
    const body = await response.text();
    return response.ok && test(body);
  } catch {
    return false;
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  checkTools();

  const service = (name) => ["--service-name", name];
  const deployments = () =>
    aws(
      options,
      [
        "lightsail",
        "get-container-service-deployments",
        ...service(options.service),
      ],
      "Reading deployments",
    ).deployments ?? [];

  if (options.list) {
    for (const d of listImages(deployments()))
      console.log(`${d.version}\t${d.state}\t${d.images.join(" ")}`);
    return;
  }

  const state = () =>
    aws(
      options,
      ["lightsail", "get-container-services", ...service(options.service)],
      "Reading the service",
    ).containerServices[0];
  const url = state().url.replace(/\/+$/, "");

  let image = options.image;
  if (!image) {
    console.log("deploy: building the image");
    run("docker", [
      "build",
      "-f",
      "apps/backend/Dockerfile",
      "-t",
      "kanban:latest",
      "--build-arg",
      `VITE_DEMO_EMAIL=${options.demoEmail}`,
      "--build-arg",
      `VITE_DEMO_PASSWORD=${options.demoPassword}`,
      "--build-arg",
      `VITE_SITE_URL=${url}`,
      ".",
    ]);
    console.log("deploy: pushing the image");
    const pushed = run("aws", [
      "lightsail",
      "push-container-image",
      ...service(options.service),
      "--label",
      options.label,
      "--image",
      "kanban:latest",
      "--region",
      options.region,
    ]);
    image = parseImageReference(pushed);
    if (!image) fail("the push did not print an image reference.");
  }
  console.log(`deploy: image ${image}`);

  // Lightsail refuses a second deployment while one is still activating: wait for it.
  const waitEnd = Date.now() + TIMEOUT_MS;
  for (let s = state(); isRollingOut(s); s = state()) {
    console.log(
      `deploy: deployment ${s.nextDeployment.version} is still ${s.nextDeployment.state.toLowerCase()}, waiting`,
    );
    if (Date.now() > waitEnd)
      fail(
        `deployment ${s.nextDeployment.version} is still activating after 10 minutes; run again when the service is RUNNING.`,
      );
    await sleep(POLL_INTERVAL_MS);
  }

  const current = deployments()[0];
  if (!current)
    fail(
      "the service has no deployment to copy; deploy the first one by hand.",
    );
  const body = {
    serviceName: options.service,
    ...withNewImage(current, options.container, image),
  };

  const dir = mkdtempSync(join(tmpdir(), "kanban-deploy-"));
  const file = join(dir, "deployment.json");
  let created;
  try {
    writeFileSync(file, JSON.stringify(body), { mode: 0o600 });
    created = aws(
      options,
      [
        "lightsail",
        "create-container-service-deployment",
        "--cli-input-json",
        `file://${file}`,
      ],
      "Creating the deployment",
      environmentValues(body),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const version =
    created?.containerService?.nextDeployment?.version ??
    created?.containerService?.currentDeployment?.version;
  console.log(
    `deploy: deployment ${version ?? "?"} created, waiting for RUNNING`,
  );

  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const s = state();
    const reached =
      s.state === "RUNNING" &&
      (version === undefined || (s.currentDeployment?.version ?? 0) >= version);
    if (reached) break;
    if (Date.now() > deadline)
      fail("the service is not RUNNING after 10 minutes.");
    await sleep(POLL_INTERVAL_MS);
  }

  if (!(await check(url, "/health/ready", {}, (text) => /ok/i.test(text))))
    fail(`${url}/health/ready does not answer ok.`);
  if (
    !(await check(url, "/", { Accept: "text/html" }, (text) =>
      text.includes('<div id="root">'),
    ))
  ) {
    fail(`${url}/ does not return the web app.`);
  }
  console.log(`deploy: ${url} is running ${image}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => fail(error.message));
}
