import { HttpException } from "@nestjs/common";
import { describe, expect, it } from "vitest";

import { AiQuotaService } from "./ai-quota.service";

const day = (d: string) => new Date(`${d}T10:00:00Z`);

describe("the daily AI quota", () => {
  it("stops a person at their limit with 429, and leaves others alone", () => {
    const quota = new AiQuotaService({ perUser: 2, total: 100 });
    quota.consume("a", day("2026-01-01"));
    quota.consume("a", day("2026-01-01"));

    let stopped: unknown;
    try {
      quota.consume("a", day("2026-01-01"));
    } catch (e) {
      stopped = e;
    }
    expect(stopped).toBeInstanceOf(HttpException);
    expect(stopped).toHaveProperty("status", 429);
    expect(() => quota.consume("b", day("2026-01-01"))).not.toThrow();
  });

  it("stops everyone at the service-wide ceiling", () => {
    const quota = new AiQuotaService({ perUser: 10, total: 2 });
    quota.consume("a", day("2026-01-01"));
    quota.consume("b", day("2026-01-01"));
    expect(() => quota.consume("c", day("2026-01-01"))).toThrow(HttpException);
  });

  it("starts again the next day", () => {
    const quota = new AiQuotaService({ perUser: 1, total: 1 });
    quota.consume("a", day("2026-01-01"));
    expect(() => quota.consume("a", day("2026-01-01"))).toThrow(HttpException);
    expect(() => quota.consume("a", day("2026-01-02"))).not.toThrow();
  });
});
