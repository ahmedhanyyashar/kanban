import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    // `prisma generate` runs on install, where no database address is set; it does not connect, so the local address stands in
    url:
      process.env.DATABASE_URL ??
      "postgresql://postgres:postgres@localhost:5432/kanban",
  },
});
