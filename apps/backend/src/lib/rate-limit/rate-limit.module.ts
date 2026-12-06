import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";

import { env } from "@/env";

/** The default limit for every route; a route that needs a different one says so with @Throttle. */
@Module({
  imports: [
    ThrottlerModule.forRoot([
      { ttl: 60_000, limit: env.API_REQUESTS_PER_MINUTE },
    ]),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class RateLimitModule {}
