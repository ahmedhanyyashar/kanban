import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { AppModule } from "@/app.module";
import { AI_LIMITS } from "@/modules/ai/ai-quota.service";
import { AiService } from "@/modules/ai/ai.service";

// The daily quota over real HTTP: a person who has used it is answered 429, and another person is not.
const ORIGIN = "http://localhost:3100";
const run = Date.now();
const stub = { summarizeBoard: () => Promise.resolve({ headline: "ok" }) };

let app: INestApplication;
const cookies: Record<string, string> = {};
const boards: Record<string, string> = {};

async function signUpWithBoard(name: string) {
  const response = await request(app.getHttpServer())
    .post("/api/auth/sign-up/email")
    .set("Origin", ORIGIN)
    .send({
      name,
      email: `${name}-${run}@example.com`,
      password: "password1234",
    });
  cookies[name] = z
    .array(z.string())
    .parse(response.headers["set-cookie"])
    .map((c) => c.split(";")[0])
    .join("; ");
  const created = await request(app.getHttpServer())
    .post("/boards")
    .set("Origin", ORIGIN)
    .set("Cookie", cookies[name] ?? "")
    .send({ title: name });
  boards[name] = z
    .object({ data: z.object({ board: z.object({ id: z.string() }) }) })
    .parse(created.body).data.board.id;
}

const ask = async (who: string) =>
  (
    await request(app.getHttpServer())
      .post(`/boards/${boards[who]}/ai/summary`)
      .set("Origin", ORIGIN)
      .set("Cookie", cookies[who] ?? "")
  ).status;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(AiService)
    .useValue(stub)
    .overrideProvider(AI_LIMITS)
    .useValue({ perUser: 2, total: 100 })
    .compile();
  app = moduleRef.createNestApplication();
  await app.init();
  await signUpWithBoard("heavy");
  await signUpWithBoard("light");
});

afterAll(() => app.close());

describe("the daily AI quota", () => {
  it("answers 429 once a person has used theirs, and not another person", async () => {
    expect([await ask("heavy"), await ask("heavy")]).toEqual([200, 200]);
    expect(await ask("heavy")).toBe(429);
    expect(await ask("light")).toBe(200);
  });
});
