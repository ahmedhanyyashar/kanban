import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { lockColumn } from "@/lib/database/lock.js";
import { PrismaService } from "@/lib/database/prisma.service.js";

import { ActivityService } from "../activity/activity.service.js";
import { BoardGateway } from "../board/board.gateway.js";
import type { BoardAccess } from "../board/board.guard.js";

import type { CreateColumnDto, UpdateColumnDto } from "./column.dto.js";

type Actor = { id: string; name: string };

/** The gap between neighbouring columns, the same step the first four use; a move picks a number between two. */
const COLUMN_STEP = 1000;

@Injectable()
export class ColumnService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: BoardGateway,
    private readonly activity: ActivityService,
  ) {}

  async create(board: BoardAccess, actor: Actor, dto: CreateColumnDto) {
    const { column, entry } = await this.prisma.$transaction(async (tx) => {
      // one create at a time per board, so two never read the same last position
      await tx.$queryRaw`SELECT 1 FROM "board" WHERE "id" = ${board.id}::uuid FOR UPDATE`;
      const lastColumn = await tx.column.findFirst({
        where: { boardId: board.id },
        orderBy: [{ position: "desc" }, { id: "asc" }],
        select: { position: true },
      });

      const created = await tx.column.create({
        data: {
          boardId: board.id,
          title: dto.title,
          isDone: dto.isDone ?? false,
          position: (lastColumn?.position.toNumber() ?? 0) + COLUMN_STEP,
        },
      });
      const recorded = await this.activity.record(tx, board.id, actor, {
        action: "column.created",
        columnId: created.id,
        title: created.title,
      });
      return { column: created, entry: recorded };
    });

    this.gateway.emitToBoard(board.id, "column:created", column);
    this.gateway.emitToBoard(board.id, "activity:new", entry);

    return { column };
  }

  async update(
    board: BoardAccess,
    actor: Actor,
    columnId: string,
    dto: UpdateColumnDto,
  ) {
    const fields = Object.entries({
      title: dto.title,
      position: dto.position,
      done: dto.isDone,
    })
      .filter(([, value]) => value !== undefined)
      .map(([name]) => name);

    const { column, entry } = await this.prisma.$transaction(async (tx) => {
      const result = await tx.column.updateMany({
        where: {
          id: columnId,
          boardId: board.id,
        },
        data: {
          ...(dto.title !== undefined && { title: dto.title }),
          ...(dto.position !== undefined && { position: dto.position }),
          ...(dto.isDone !== undefined && { isDone: dto.isDone }),
        },
      });

      if (result.count === 0) {
        throw new NotFoundException("Column not found");
      }

      const updated = await tx.column.findUniqueOrThrow({
        where: { id: columnId },
      });
      const recorded = await this.activity.record(tx, board.id, actor, {
        action: "column.updated",
        columnId,
        title: updated.title,
        fields,
      });
      return { column: updated, entry: recorded };
    });

    this.gateway.emitToBoard(board.id, "column:updated", column);
    this.gateway.emitToBoard(board.id, "activity:new", entry);

    return { column };
  }

  async delete(board: BoardAccess, actor: Actor, columnId: string) {
    const entry = await this.prisma.$transaction(async (tx) => {
      // hold the column so a task moved into it settles first and is counted below
      await lockColumn(tx, columnId);
      const column = await tx.column.findFirst({
        where: {
          id: columnId,
          boardId: board.id,
        },
        select: { id: true, title: true },
      });

      if (!column) {
        throw new NotFoundException("Column not found");
      }

      const taskCount = await tx.task.count({
        where: {
          columnId,
          boardId: board.id,
        },
      });

      if (taskCount > 0) {
        throw new BadRequestException(
          "Cannot delete a column that contains tasks",
        );
      }

      await tx.column.delete({
        where: { id: columnId },
      });
      return this.activity.record(tx, board.id, actor, {
        action: "column.deleted",
        columnId,
        title: column.title,
      });
    });

    this.gateway.emitToBoard(board.id, "column:deleted", {
      id: columnId,
    });
    this.gateway.emitToBoard(board.id, "activity:new", entry);

    return { success: true };
  }
}
