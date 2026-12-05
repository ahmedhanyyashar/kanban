import { PrismaPg } from "@prisma/adapter-pg";

import { env } from "@/env";
import { PrismaClient } from "@/generated/prisma/client";
import { createAuth } from "@/lib/auth/auth";
import { resetDemo } from "@/lib/demo/demo";

// Restores the demo people and board to the seed: SEED_PASSWORD (default password1234) and SEED_EMAIL_DOMAIN
// are the ones the demo was seeded with. Meant to run on a schedule against the live database.
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
});

resetDemo({
  db,
  auth: createAuth(db),
  domain: process.env["SEED_EMAIL_DOMAIN"] ?? "example.com",
  password: process.env["SEED_PASSWORD"] ?? "password1234",
})
  .then(() => console.log("demo restored to the seed"))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
