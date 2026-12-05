import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { apiErrorSchema } from "@repo/shared/contracts/api-error";

import { AppModule } from "@/app.module";

const ORIGIN = "http://localhost:3100";
const run = Date.now();

let app: INestApplication;
let cookie = "";

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication();
  await app.init();
  const response = await request(app.getHttpServer())
    .post("/api/auth/sign-up/email")
    .set("Origin", ORIGIN)
    .send({
      name: "http",
      email: `http-${run}@example.com`,
      password: "password1234",
    });
  cookie = z
    .array(z.string())
    .parse(response.headers["set-cookie"])
    .map((c) => c.split(";")[0])
    .join("; ");
});

afterAll(() => app.close());

describe("answers to a signed-in person", () => {
  it("are not kept by a shared cache", async () => {
    for (const path of ["/boards", "/boards/not-an-id", "/health"]) {
      const res = await request(app.getHttpServer())
        .get(path)
        .set("Cookie", cookie);
      expect(res.headers["cache-control"], path).toBe("no-store");
    }
  });

  it("are not kept by a shared cache when the person is refused", async () => {
    const res = await request(app.getHttpServer()).get("/boards");
    expect(res.status).toBe(401);
    expect(res.headers["cache-control"]).toBe("no-store");
  });
});

describe("a request body that is too large", () => {
  it("is refused with 413 in the error envelope", async () => {
    const res = await request(app.getHttpServer())
      .post("/boards")
      .set("Origin", ORIGIN)
      .set("Cookie", cookie)
      .send({ title: "x".repeat(200_000) });
    expect(res.status).toBe(413);
    expect(apiErrorSchema.parse(res.body).error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("is refused on the sign-in routes too", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/auth/sign-in/email")
      .set("Origin", ORIGIN)
      .send({ email: "a@example.com", password: "x".repeat(200_000) });
    expect(res.status).toBe(413);
  });
});
