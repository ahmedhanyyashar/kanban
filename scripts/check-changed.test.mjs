import assert from "node:assert/strict";
import { test } from "node:test";

import { classify } from "./check-changed.mjs";

test("docs only selects no package and passes", () => {
  assert.equal(classify("docs/a.md\r\nREADME.md\r\n", []).mode, "root");
});

test("root config only passes", () => {
  assert.equal(classify("package.json\nturbo.json\n", []).mode, "root");
});

test("a package file with a selected package runs the package checks", () => {
  assert.equal(classify("apps/web/src/a.ts\r\n", ["web"]).mode, "packages");
});

test("a package file with no package selected fails", () => {
  assert.equal(classify("apps/web/src/a.ts\ndocs/a.md\n", []).mode, "error");
});

test("an empty change is nothing", () => {
  assert.equal(classify("\n", []).mode, "none");
});
