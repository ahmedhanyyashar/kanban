import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { expect } from "vitest";
import { z } from "zod";

import { AppModule } from "@/app.module";

export const ORIGIN = "http://localhost:3100";
export const PASSWORD = "password1234";
export const run = Date.now();

const data = z.object({ success: z.literal(true), data: z.unknown() });

/** A throwaway app on the run's database, with people who can sign up and send requests. */
export class Api {
  app!: INestApplication;
  cookies: Record<string, string> = {};
  ids: Record<string, string> = {};

  async start() {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    this.app = moduleRef.createNestApplication();
    await this.app.init();
  }

  stop() {
    return this.app.close();
  }

  emailOf(name: string) {
    return `${name}-${run}@example.com`;
  }

  async signUp(name: string) {
    const response = await request(this.app.getHttpServer())
      .post("/api/auth/sign-up/email")
      .set("Origin", ORIGIN)
      .send({ name, email: this.emailOf(name), password: PASSWORD });
    expect(response.status).toBe(200);
    this.cookies[name] = z
      .array(z.string())
      .parse(response.headers["set-cookie"])
      .map((cookie) => cookie.split(";")[0])
      .join("; ");
    this.ids[name] = z
      .object({ user: z.object({ id: z.string() }) })
      .parse(response.body).user.id;
  }

  /** Sends a request as a signed-in person (or nobody) and returns the status and the unwrapped data. */
  async call(
    who: string | null,
    method: "get" | "post" | "patch" | "delete",
    path: string,
    body?: object,
  ) {
    const req = request(this.app.getHttpServer())
      [method](path)
      .set("Origin", ORIGIN);
    if (who) req.set("Cookie", this.cookies[who] ?? "");
    const response = await (body ? req.send(body) : req);
    const parsed = data.safeParse(response.body);
    return {
      status: response.status,
      data: parsed.success ? parsed.data.data : undefined,
      body: z.unknown().parse(response.body),
    };
  }
}

export const idOf = z.object({ id: z.string() });

/** A board's detail answer: its columns, in order. */
export const boardDetail = z.object({
  board: z.object({
    id: z.string(),
    title: z.string(),
    description: z.string().nullable().optional(),
    color: z.string().nullable().optional(),
    columns: z.array(
      z.object({ id: z.string(), title: z.string(), position: z.number() }),
    ),
  }),
});

/** Creates a board as `who` and returns its id and the ids of its first columns. */
export async function createBoard(api: Api, who: string, title: string) {
  const made = await api.call(who, "post", "/boards", { title });
  expect(made.status).toBe(201);
  const id = z.object({ board: idOf }).parse(made.data).board.id;
  const detail = await api.call(who, "get", `/boards/${id}`);
  const columnIds = boardDetail
    .parse(detail.data)
    .board.columns.map((c) => c.id);
  return { id, columnIds };
}
