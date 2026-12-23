import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AppModule } from "@/app.module";
import { serveWeb } from "@/lib/web/serve-web";

// The whole app serving a built web app, as in production, asked over a real port.
const dir = mkdtempSync(join(tmpdir(), "web-page-"));
let app: NestExpressApplication;
let url = "";

beforeAll(async () => {
  writeFileSync(join(dir, "index.html"), "<!doctype html><title>app</title>");
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  });
  serveWeb(app, dir);
  await app.listen(0);
  url = await app.getUrl();
});

afterAll(async () => {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("the root address", () => {
  it("answers the page to a client that accepts anything", async () => {
    for (const method of ["get", "head"] as const) {
      const res = await request(url)[method]("/").set("Accept", "*/*");
      expect(res.status, method).toBe(200);
      expect(res.headers["content-type"], method).toContain("text/html");
    }
  });
});
