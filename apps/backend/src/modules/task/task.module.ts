import { Module } from "@nestjs/common";

import { ActivityModule } from "../activity/activity.module.js";
import { BoardModule } from "../board/board.module.js";

import { TaskController } from "./task.controller.js";
import { TaskService } from "./task.service.js";

@Module({
  imports: [BoardModule, ActivityModule],
  controllers: [TaskController],
  providers: [TaskService],
  exports: [TaskService],
})
export class TaskModule {}
