import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Api, ORIGIN, PASSWORD, run } from "./helpers";

const api = new Api();

beforeAll(() => api.start());
afterAll(() => api.stop());

const signUp = (email: string, name = "Person") =>
  request(api.app.getHttpServer())
    .post("/api/auth/sign-up/email")
    .set("Origin", ORIGIN)
    .send({ name, email, password: PASSWORD });

describe("one account per email", () => {
  it("treats an email in another letter case as the same account", async () => {
    const first = await signUp(`Case-${run}@Example.com`);
    expect(first.status).toBe(200);
    const second = await signUp(`case-${run}@example.com`);
    expect(second.status).toBeGreaterThanOrEqual(400);
    expect(second.status).toBeLessThan(500);
  });

  it("makes one account when two sign-ups arrive together", async () => {
    const email = `twin-${run}@example.com`;
    const [a, b] = await Promise.all([signUp(email), signUp(email)]);
    const statuses = [a.status, b.status].sort();
    expect(statuses[0]).toBe(200);
    expect(statuses[1]).toBeGreaterThanOrEqual(400);
    expect(statuses[1]).toBeLessThan(500);
  });
});

describe("devices per person", () => {
  it("ends the least recently used session when a sixth sign-in comes", async () => {
    const api = new Api();
    await api.start();
    try {
      await api.signUp("dora");
      const first = api.cookies["dora"] ?? "";
      for (let i = 0; i < 5; i += 1) {
        const res = await request(api.app.getHttpServer())
          .post("/api/auth/sign-in/email")
          .set("Origin", ORIGIN)
          .send({ email: api.emailOf("dora"), password: PASSWORD });
        expect(res.status).toBe(200);
      }
      const old = await request(api.app.getHttpServer())
        .get("/api/auth/get-session")
        .set("Cookie", first);
      expect(old.body).toBeNull();
    } finally {
      await api.stop();
    }
  });
});
