import assert from "node:assert/strict";
import { test } from "node:test";

import {
  environmentValues,
  isRollingOut,
  listImages,
  parseArgs,
  parseImageReference,
  safeDetail,
  withNewImage,
} from "./deploy.mjs";

test("a service rolling out a deployment is told from an idle one", () => {
  assert.equal(isRollingOut({ nextDeployment: { state: "ACTIVATING" } }), true);
  assert.equal(isRollingOut({ nextDeployment: { state: "ACTIVE" } }), false);
  assert.equal(isRollingOut({ nextDeployment: { state: "FAILED" } }), false);
  assert.equal(isRollingOut({ nextDeployment: { state: "INACTIVE" } }), false);
  assert.equal(isRollingOut({ state: "RUNNING" }), false);
});

test("collects the environment values of a deployment body", () => {
  const body = {
    containers: { app: { environment: { A: "secret-a", B: "", C: 3 } } },
  };
  assert.deepEqual(environmentValues(body), ["secret-a", "3"]);
  assert.deepEqual(environmentValues({ containers: { app: {} } }), []);
});

test("the error detail is the first line, cut, and never holds a secret", () => {
  assert.equal(safeDetail("Refused: busy\nmore", ["xyz"]), "Refused: busy");
  assert.equal(safeDetail("a".repeat(300)).length, 200);
  assert.equal(safeDetail("bad value hunter2 here", ["hunter2"]), "");
  assert.equal(safeDetail(undefined), "");
});

test("parses the image reference from the push output", () => {
  const out =
    'Digest: sha256:abc\nRefer to this image as ":kanban.app.7" in deployments.\n';
  assert.equal(parseImageReference(out), ":kanban.app.7");
  assert.equal(parseImageReference("nothing"), null);
});

test("copies the deployment with a new image and keeps the rest", () => {
  const current = {
    version: 3,
    containers: {
      app: {
        image: ":kanban.app.2",
        environment: { A: "1" },
        ports: { 3001: "HTTP" },
      },
    },
    publicEndpoint: {
      containerName: "app",
      containerPort: 3001,
      healthCheck: { path: "/health/live" },
    },
  };
  const next = withNewImage(current, "app", ":kanban.app.3");
  assert.equal(next.containers.app.image, ":kanban.app.3");
  assert.deepEqual(next.containers.app.environment, { A: "1" });
  assert.deepEqual(next.publicEndpoint, current.publicEndpoint);
  assert.equal(current.containers.app.image, ":kanban.app.2");
  assert.equal(next.version, undefined);
  assert.throws(() => withNewImage(current, "web", "x"));
});

test("lists the images of each deployment", () => {
  const rows = listImages([
    {
      version: 2,
      state: "ACTIVE",
      containers: { app: { image: ":kanban.app.2" } },
    },
  ]);
  assert.deepEqual(rows, [
    { version: 2, state: "ACTIVE", images: [":kanban.app.2"] },
  ]);
});

test("options take defaults and flags", () => {
  const defaults = parseArgs([], {});
  assert.equal(defaults.service, "kanban");
  assert.equal(defaults.region, "eu-north-1");
  assert.equal(defaults.demoEmail, "alex@example.com");
  const set = parseArgs(["--image", ":kanban.app.1", "--list"], {
    VITE_DEMO_EMAIL: "a@b.c",
  });
  assert.equal(set.image, ":kanban.app.1");
  assert.equal(set.list, true);
  assert.equal(set.demoEmail, "a@b.c");
  assert.throws(() => parseArgs(["--nope"], {}));
});
