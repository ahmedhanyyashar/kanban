import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import type { Request, Response } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { compress } from "./compress";
import { noStore } from "./no-store";

describe("http policy", () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({}).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.use(compress, noStore);
    app.use((req: Request, res: Response) => {
      res.json(
        req.path === "/big" ? { text: "kanban ".repeat(500) } : { ok: true },
      );
    });
    await app.init();
  });

  afterAll(() => app.close());

  it("tells shared caches not to keep an answer", async () => {
    const res = await request(app.getHttpServer()).get("/small");
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("compresses a large text answer when the client accepts it", async () => {
    const res = await request(app.getHttpServer())
      .get("/big")
      .set("Accept-Encoding", "gzip");
    expect(res.headers["content-encoding"]).toBe("gzip");
    expect(res.body).toEqual({ text: "kanban ".repeat(500) });
  });

  it("leaves a small answer and a client that asks for none alone", async () => {
    const small = await request(app.getHttpServer())
      .get("/small")
      .set("Accept-Encoding", "gzip");
    expect(small.headers["content-encoding"]).toBeUndefined();
    const plain = await request(app.getHttpServer())
      .get("/big")
      .set("Accept-Encoding", "identity");
    expect(plain.headers["content-encoding"]).toBeUndefined();
  });
});
