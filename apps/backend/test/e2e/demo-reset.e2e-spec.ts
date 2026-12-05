import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PrismaClient } from "@/generated/prisma/client";
import { createAuth } from "@/lib/auth/auth";
import { resetDemo, seedDemo, USERS } from "@/lib/demo/demo";

// The demo reset against a real database: whatever a visitor did to the shared account, the seed comes back.
const domain = "demo-reset.example.com";
const password = "password1234";
const owner = `alex@${domain}`;

let db: PrismaClient;
let demo: Parameters<typeof seedDemo>[0];

const snapshot = async () => {
  const boards = await db.board.findMany({
    where: { owner: { email: owner } },
    select: {
      title: true,
      color: true,
      _count: { select: { tasks: true, columns: true, members: true } },
    },
  });
  const people = await db.user.findMany({
    where: { email: { endsWith: `@${domain}` } },
    select: { email: true, name: true, image: true },
    orderBy: { email: "asc" },
  });
  return { boards, people };
};

beforeAll(() => {
  db = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env["DATABASE_URL"] ?? "",
    }),
  });
  demo = { db, auth: createAuth(db), domain, password };
});

afterAll(() => db.$disconnect());

describe("the demo reset", () => {
  it("restores the boards, tasks, names, pictures and passwords a visitor changed", async () => {
    await seedDemo(demo);
    const seeded = await snapshot();
    expect(seeded.people).toHaveLength(USERS.length);
    expect(seeded.boards[0]?._count.tasks).toBeGreaterThan(0);

    // a visitor vandalises the shared account
    const user = await db.user.findUniqueOrThrow({ where: { email: owner } });
    await db.task.deleteMany({ where: { board: { ownerId: user.id } } });
    await db.board.updateMany({
      where: { ownerId: user.id },
      data: { title: "pwned" },
    });
    await db.board.create({
      data: {
        title: "spam",
        ownerId: user.id,
        members: { create: { userId: user.id, role: "owner" } },
      },
    });
    await db.user.update({
      where: { id: user.id },
      data: { name: "Vandal", image: "https://tracker.example/p.png" },
    });
    await db.account.updateMany({
      where: { userId: user.id },
      data: { password: "not-a-hash" },
    });
    await expect(
      demo.auth.api.signInEmail({ body: { email: owner, password } }),
    ).rejects.toThrow();

    await resetDemo(demo);

    expect(await snapshot()).toEqual(seeded);
    const session = await demo.auth.api.signInEmail({
      body: { email: owner, password },
    });
    expect(session.user.email).toBe(owner);
  });
});
