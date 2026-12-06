import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

import { describe, expect, it } from "vitest";

import { envSchema } from "./env";

const example = readFileSync(join(__dirname, "../.env.example"), "utf8");

describe(".env.example", () => {
  it("satisfies the schema as it is", () => {
    expect(() => envSchema.parse(parseEnv(example))).not.toThrow();
  });

  it("keeps the production limit of five sign-in and sign-up attempts a minute unless it is set", () => {
    const template = parseEnv(example);
    expect(envSchema.parse(template).AUTH_ATTEMPTS_PER_MINUTE).toBe(5);
    expect(envSchema.parse(template).API_REQUESTS_PER_MINUTE).toBe(120);
    expect(
      envSchema.parse({ ...template, AUTH_ATTEMPTS_PER_MINUTE: "100" })
        .AUTH_ATTEMPTS_PER_MINUTE,
    ).toBe(100);
  });

  it("rejects the template's development secret in production", () => {
    const template = parseEnv(example);
    expect(() =>
      envSchema.parse({ ...template, NODE_ENV: "production" }),
    ).toThrow(/development secret/);
    expect(() =>
      envSchema.parse({
        ...template,
        NODE_ENV: "production",
        BETTER_AUTH_SECRET: "x".repeat(40),
      }),
    ).not.toThrow();
  });

  it("is named in the deploy guide for every variable it requires", () => {
    const guide = readFileSync(
      join(__dirname, "../../../docs/deploying.md"),
      "utf8",
    );
    const required = Object.entries(envSchema.shape)
      .filter(([, type]) => !type.safeParse(undefined).success)
      .map(([name]) => name);
    for (const name of required) expect(guide).toContain(name);
  });

  it("documents every variable the app reads, and nothing else", () => {
    const documented = [...example.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)].map(
      (match) => match[1],
    );
    const read = Object.keys(envSchema.shape).filter((n) => n !== "NODE_ENV");
    expect(documented.sort()).toEqual(read.sort());
  });
});
