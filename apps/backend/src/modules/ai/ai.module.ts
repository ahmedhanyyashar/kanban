import { Module } from "@nestjs/common";

import { env } from "@/env";

import { BoardModule } from "../board/board.module.js";
import { TaskModule } from "../task/task.module.js";

import { AiQuotaGuard } from "./ai-quota.guard.js";
import { AI_LIMITS, AiQuotaService } from "./ai-quota.service.js";
import { AiController } from "./ai.controller.js";
import { AiService } from "./ai.service.js";

@Module({
  imports: [BoardModule, TaskModule],
  controllers: [AiController],
  providers: [
    AiService,
    AiQuotaService,
    AiQuotaGuard,
    {
      provide: AI_LIMITS,
      useValue: {
        perUser: env.AI_DAILY_LIMIT_PER_USER,
        total: env.AI_DAILY_LIMIT_TOTAL,
      },
    },
  ],
})
export class AiModule {}
