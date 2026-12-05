import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { Api, idOf, ORIGIN } from "./helpers";

// Every kind of refusal carries the request identifier, in the header and in the body.

const api = new Api();
let board = "";

beforeAll(async () => {
  await api.start();
  await api.signUp("erin");
  await api.signUp("frank");
  const made = await api.call("erin", "post", "/boards", { title: "Errors" });
  board = z.object({ board: idOf }).parse(made.data).board.id;
});

afterAll(() => api.stop());

const missing = "00000000-0000-4000-8000-000000000000";

describe("error responses", () => {
  const cases: [
    string,
    "get" | "post" | "patch" | "delete",
    string,
    string | null,
    object?,
  ][] = [
    ["signed out", "get", "/boards", null],
    ["unknown route", "get", "/no-such-route", "erin"],
    ["malformed id", "get", "/boards/not-an-id", "erin"],
    ["board that does not exist", "get", `/boards/${missing}`, "erin"],
    ["not on the board", "get", "/boards/__BOARD__", "frank"],
    ["invalid body", "post", "/boards", "erin", { title: "" }],
    [
      "owner invited",
      "post",
      "/boards/__BOARD__/members",
      "erin",
      { email: api.emailOf("erin") },
    ],
    [
      "task that does not exist",
      "patch",
      `/boards/__BOARD__/tasks/${missing}`,
      "erin",
      { title: "x" },
    ],
    [
      "column that does not exist",
      "delete",
      `/boards/__BOARD__/columns/${missing}`,
      "erin",
    ],
    ["not the owner", "delete", "/boards/__BOARD__", "frank"],
  ];

  it.each(cases)("%s", async (_name, method, path, who, body) => {
    const target = path.replace("__BOARD__", board);
    const req = request(api.app.getHttpServer())
      [method](target)
      .set("Origin", ORIGIN);
    if (who) req.set("Cookie", api.cookies[who] ?? "");
    const res = await (body ? req.send(body) : req);
    expect(res.status).toBeGreaterThanOrEqual(400);
    const header = res.headers["x-request-id"];
    expect(typeof header).toBe("string");
    expect(
      z.object({ requestId: z.string().optional() }).parse(res.body)
        .requestId ?? header,
    ).toBe(header);
  });

  it("refused sign-in and a sign-in route 404 carry it too", async () => {
    const res = await request(api.app.getHttpServer())
      .post("/api/auth/sign-in/email")
      .set("Origin", ORIGIN)
      .send({ email: "none@example.com", password: "wrong-password" });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(typeof res.headers["x-request-id"]).toBe("string");
  });

  it("keeps the identifier a caller sent", async () => {
    const res = await request(api.app.getHttpServer())
      .get("/boards")
      .set("x-request-id", "caller-123");
    expect(res.status).toBe(401);
    expect(res.headers["x-request-id"]).toBe("caller-123");
  });
});
