import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";

import { env } from "@/env";
import { PrismaClient } from "@/generated/prisma/client";

const STATEMENT_TIMEOUT_MS = 10_000;
/**
 * Connections this process may hold open at once (the pool). Neon limits connections per compute
 * (about a hundred on the smallest) and a direct connection counts against it, so this stays far
 * below it for one instance; raise it only with the ceiling and the instance count in view.
 */
export const POOL_MAX = 10;
/** How long a request waits for a free connection before it fails, instead of queuing for ever. */
const POOL_CONNECTION_TIMEOUT_MS = 5_000;
const TRANSACTION_TIMEOUT_MS = 15_000;

/**
 * The generated PrismaClient as an injectable. The schema is `prisma/schema.prisma` and the client is
 * generated into `src/generated`, not committed. The `PrismaPg` driver adapter is required since Prisma 7; the log levels are Prisma's own constructor option.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL,
        // a statement that runs longer than this is cancelled by the database
        statement_timeout: STATEMENT_TIMEOUT_MS,
        max: POOL_MAX,
        connectionTimeoutMillis: POOL_CONNECTION_TIMEOUT_MS,
      }),
      // an interactive transaction that runs longer than this is rolled back
      transactionOptions: { timeout: TRANSACTION_TIMEOUT_MS, maxWait: 5_000 },
      log:
        env.NODE_ENV === "development"
          ? (["query", "info", "warn", "error"] as const)
          : (["error"] as const),
    });
  }

  async onModuleInit() {
    await this.$connect();
    await this.$queryRaw`SELECT 1`;
    this.logger.log("Database connected");
  }

  async onModuleDestroy() {
    await this.$disconnect();
    this.logger.log("Database disconnected");
  }

  /** Rejects when the database cannot be reached; /health/ready awaits it. */
  async ping() {
    await this.$queryRaw`SELECT 1`;
  }
}
