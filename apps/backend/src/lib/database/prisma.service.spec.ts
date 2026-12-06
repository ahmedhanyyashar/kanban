import { describe, expect, it, vi } from "vitest";

const adapterOptions = vi.fn();
vi.mock("@prisma/adapter-pg", () => ({
  PrismaPg: class {
    constructor(options: unknown) {
      adapterOptions(options);
    }
  },
}));
vi.mock("@/generated/prisma/client", () => ({ PrismaClient: class {} }));
vi.mock("@/env", () => ({
  env: { DATABASE_URL: "postgresql://u:p@db/x", NODE_ENV: "test" },
}));

import { POOL_MAX, PrismaService } from "./prisma.service";

describe("the database pool", () => {
  it("is given a size and a wait limit", () => {
    new PrismaService();
    expect(POOL_MAX).toBe(10);
    expect(adapterOptions).toHaveBeenCalledWith(
      expect.objectContaining({ max: POOL_MAX, connectionTimeoutMillis: 5000 }),
    );
  });
});
