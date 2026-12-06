import { createServer } from "node:http";

import { afterEach, describe, expect, it, vi } from "vitest";
import { mockDeep } from "vitest-mock-extended";
import { z } from "zod";

import type { PrismaClient } from "@/generated/prisma/client";

const base: Record<string, string | number> = {
  AUTH_ATTEMPTS_PER_MINUTE: 5,
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3001",
  TRUSTED_ORIGINS: "http://localhost:3100",
};
const envValues: Record<string, string | undefined> = {};

vi.mock("@/env", () => ({
  env: new Proxy(
    {},
    {
      get: (_target, key: string) =>
        key in envValues ? envValues[key] : base[key],
    },
  ),
}));

afterEach(() => {
  for (const key of Object.keys(envValues)) delete envValues[key];
});

async function build() {
  vi.resetModules();
  const { createAuth } = await import("./auth.js");
  return createAuth(mockDeep<PrismaClient>());
}

describe("createAuth", () => {
  it("limits sign-in and sign-up in every environment", async () => {
    const { rateLimit } = (await build()).options;
    expect(rateLimit?.enabled).toBe(true);
    expect(rateLimit?.customRules?.["/sign-in/email"]).toEqual({
      window: 60,
      max: 5,
    });
  });
});

describe("sign-up bot check", () => {
  const signUp = (headers: Record<string, string> = {}) =>
    new Request("http://localhost:3001/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3100",
        ...headers,
      },
      body: JSON.stringify({
        name: "a",
        email: "a@example.com",
        password: "password1234",
      }),
    });

  /** A stand-in for the provider's verify endpoint: accepts only the token "good" and records what it was sent. */
  async function stubProvider() {
    const seen: { secret?: string; response?: string }[] = [];
    const server = createServer((req, res) => {
      let raw = "";
      req.on("data", (chunk: Buffer) => (raw += chunk.toString()));
      req.on("end", () => {
        const body = z
          .object({ secret: z.string(), response: z.string() })
          .parse(JSON.parse(raw));
        seen.push(body);
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ success: body.response === "good" }));
      });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    envValues["TURNSTILE_SECRET_KEY"] = "secret-1";
    envValues["TURNSTILE_VERIFY_URL"] = `http://127.0.0.1:${port}/verify`;
    return { seen, close: () => server.close() };
  }

  it("refuses a sign-up with no token or a bad token, and checks with the secret", async () => {
    const provider = await stubProvider();
    const auth = await build();
    const missing = await auth.handler(signUp());
    expect(missing.status).toBe(400);
    const bad = await auth.handler(signUp({ "x-captcha-response": "bad" }));
    expect(bad.status).toBe(403);
    expect(provider.seen).toEqual([
      expect.objectContaining({ secret: "secret-1", response: "bad" }),
    ]);
    provider.close();
  });

  it("lets a good token on to the sign-up, and asks nothing when no secret is set", async () => {
    const provider = await stubProvider();
    const auth = await build();
    const good = await auth.handler(signUp({ "x-captcha-response": "good" }));
    expect(await good.text()).toContain("FAILED_TO_CREATE_USER");
    provider.close();

    delete envValues["TURNSTILE_SECRET_KEY"];
    const open = await (await build()).handler(signUp());
    expect(await open.text()).toContain("FAILED_TO_CREATE_USER");
  });
});
