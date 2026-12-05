import { Module } from "@nestjs/common";

import { DatabaseModule } from "@/lib/database/database.module.js";

import { ActivityService } from "./activity.service.js";

@Module({
  imports: [DatabaseModule],
  providers: [ActivityService],
  exports: [ActivityService],
})
export class ActivityModule {}
