import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { Prisma } from "@/generated/prisma/client";
import { lockColumn } from "@/lib/database/lock.js";
import { PrismaService } from "@/lib/database/prisma.service.js";

import { ActivityService } from "../activity/activity.service.js";
import { BoardGateway } from "../board/board.gateway.js";

import type {
  CreateTaskDto,
  ListTasksQueryDto,
  MoveTaskDto,
  UpdateTaskDto,
} from "./task.dto.js";

const taskInclude = {
  assignee: {
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
    },
  },
} satisfies Prisma.TaskInclude;

type ActivityEntryRow = Awaited<ReturnType<ActivityService["record"]>>;

type GeneratedTask = {
  title: string;
  description: string;
  priority: "low" | "medium" | "high" | "urgent";
};

@Injectable()
export class TaskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly boardGateway: BoardGateway,
    private readonly activity: ActivityService,
  ) {}

  private async ensureColumnInBoard(columnId: string, boardId: string) {
    const column = await this.prisma.column.findFirst({
      where: { id: columnId, boardId },
      select: { id: true },
    });

    if (!column) {
      throw new BadRequestException("Column does not belong to this board");
    }
  }

  /** A task is assigned to someone who is on the board; an id from anywhere else is refused. */
  private async ensureAssigneeOnBoard(
    boardId: string,
    assigneeId: string | null | undefined,
  ) {
    if (!assigneeId) return;
    const onBoard = await this.prisma.board.findFirst({
      where: {
        id: boardId,
        OR: [
          { ownerId: assigneeId },
          { members: { some: { userId: assigneeId } } },
        ],
      },
      select: { id: true },
    });

    if (!onBoard) {
      throw new BadRequestException("The assignee is not on this board");
    }
  }

  private emit(boardId: string, event: string, payload: unknown) {
    this.boardGateway.emitToBoard(boardId, event, payload);
  }

  async listTasks(boardId: string, filters: ListTasksQueryDto) {
    const { priority, assignee, column, q } = filters;

    return this.prisma.task.findMany({
      where: {
        boardId,
        ...(priority && { priority }),
        ...(assignee && { assigneeId: assignee }),
        ...(column && { columnId: column }),
        ...(q && {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
          ],
        }),
      },
      include: taskInclude,
      orderBy: [{ position: "asc" }, { id: "asc" }],
    });
  }

  async getTaskDetails(boardId: string, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      select: {
        title: true,
        description: true,
      },
    });

    if (!task) {
      throw new NotFoundException("Task not found");
    }

    return task;
  }

  async createTask(
    boardId: string,
    user: { id: string; name: string },
    dto: CreateTaskDto,
  ) {
    await this.ensureColumnInBoard(dto.columnId, boardId);
    await this.ensureAssigneeOnBoard(boardId, dto.assigneeId);

    const task = await this.prisma.$transaction(async (tx) => {
      // Append the task after the last one in its column; the column row is held until commit, so
      // two creates in the same column cannot read the same last position.
      await lockColumn(tx, dto.columnId);
      const lastTask = await tx.task.findFirst({
        where: { columnId: dto.columnId },
        orderBy: [{ position: "desc" }, { id: "asc" }],
        select: { position: true },
      });
      const position = (lastTask?.position.toNumber() ?? 0) + 1000;

      const created = await tx.task.create({
        data: {
          boardId,
          columnId: dto.columnId,
          title: dto.title,
          ...(dto.description !== undefined && {
            description: dto.description,
          }),
          ...(dto.dueDate !== undefined && { dueDate: dto.dueDate }),
          ...(dto.assigneeId !== undefined && { assigneeId: dto.assigneeId }),
          priority: dto.priority,
          position,
          createdBy: user.id,
        },
        include: taskInclude,
      });

      const entry = await this.activity.record(tx, boardId, user, {
        action: "task.created",
        taskId: created.id,
        title: created.title,
      });

      return { created, entry };
    });

    this.emit(boardId, "task:created", task.created);
    this.emit(boardId, "activity:new", task.entry);

    return task.created;
  }

  async updateTask(
    boardId: string,
    taskId: string,
    user: { id: string; name: string },
    dto: UpdateTaskDto,
  ) {
    const existing = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException("Task not found");
    }

    await this.ensureAssigneeOnBoard(boardId, dto.assigneeId);

    const fields = Object.entries({
      title: dto.title,
      description: dto.description,
      priority: dto.priority,
      dueDate: dto.dueDate,
      assignee: dto.assigneeId,
    })
      .filter(([, value]) => value !== undefined)
      .map(([name]) => name);

    const { task, entry } = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.task.update({
        where: { id: taskId },
        data: {
          ...(dto.title !== undefined && { title: dto.title }),
          ...(dto.description !== undefined && {
            description: dto.description,
          }),
          ...(dto.priority !== undefined && { priority: dto.priority }),
          ...(dto.dueDate !== undefined && { dueDate: dto.dueDate }),
          ...(dto.assigneeId !== undefined && {
            assigneeId: dto.assigneeId,
          }),
        },
        include: taskInclude,
      });
      const recorded = await this.activity.record(tx, boardId, user, {
        action: "task.updated",
        taskId,
        title: updated.title,
        fields,
      });
      return { task: updated, entry: recorded };
    });

    this.emit(boardId, "task:updated", task);
    this.emit(boardId, "activity:new", entry);

    return task;
  }

  async moveTask(
    boardId: string,
    taskId: string,
    user: { id: string; name: string },
    dto: MoveTaskDto,
  ) {
    await this.ensureColumnInBoard(dto.columnId, boardId);

    const existing = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      include: {
        column: { select: { title: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException("Task not found");
    }

    const movedColumns = existing.columnId !== dto.columnId;
    let entry: ActivityEntryRow | null = null;

    const task = await this.prisma.$transaction(async (tx) => {
      // hold the column so a delete of it waits, and recheck it once held
      await lockColumn(tx, dto.columnId);
      const target = await tx.column.findFirst({
        where: { id: dto.columnId, boardId },
        select: { id: true },
      });
      if (!target) {
        throw new BadRequestException("Column does not belong to this board");
      }

      const updated = await tx.task.update({
        where: { id: taskId },
        data: {
          columnId: dto.columnId,
          position: dto.position,
        },
        include: taskInclude,
      });

      if (movedColumns) {
        const targetColumn = await tx.column.findUniqueOrThrow({
          where: { id: dto.columnId },
          select: { title: true },
        });

        entry = await this.activity.record(tx, boardId, user, {
          action: "task.moved",
          taskId: updated.id,
          title: updated.title,
          columnId: dto.columnId,
          columnTitle: targetColumn.title,
        });
      } else {
        entry = await this.activity.record(tx, boardId, user, {
          action: "task.reordered",
          taskId: updated.id,
          title: updated.title,
          columnTitle: existing.column.title,
        });
      }

      return updated;
    });

    this.emit(boardId, "task:moved", task);
    if (entry) this.emit(boardId, "activity:new", entry);

    return task;
  }

  async deleteTask(
    boardId: string,
    taskId: string,
    user: { id: string; name: string },
  ) {
    const existing = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      select: { id: true, title: true },
    });

    if (!existing) {
      throw new NotFoundException("Task not found");
    }

    const entry = await this.prisma.$transaction(async (tx) => {
      await tx.task.delete({ where: { id: taskId } });

      return this.activity.record(tx, boardId, user, {
        action: "task.deleted",
        taskId,
        title: existing.title,
      });
    });

    this.emit(boardId, "task:deleted", { id: taskId });
    this.emit(boardId, "activity:new", entry);

    return { success: true };
  }

  async createGeneratedTasks(
    boardId: string,
    columnId: string,
    user: { id: string; name: string },
    suggestions: GeneratedTask[],
  ) {
    const column = await this.prisma.column.findFirst({
      where: { id: columnId, boardId },
      select: { id: true },
    });

    if (!column) {
      throw new BadRequestException("Column does not belong to this board");
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await lockColumn(tx, columnId);
      const lastTask = await tx.task.findFirst({
        where: { columnId },
        orderBy: [{ position: "desc" }, { id: "asc" }],
        select: { position: true },
      });

      let position = lastTask?.position.toNumber() ?? 0;

      const createdTasks = [];

      for (const suggestion of suggestions) {
        position += 1000;

        const task = await tx.task.create({
          data: {
            boardId,
            columnId,
            title: suggestion.title,
            description: suggestion.description,
            priority: suggestion.priority,
            position,
            createdBy: user.id,
          },
          include: {
            assignee: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
              },
            },
          },
        });

        createdTasks.push(task);
      }

      const entry = await this.activity.record(tx, boardId, user, {
        action: "ai.generated_tasks",
        taskIds: createdTasks.map((task) => task.id),
      });

      return { createdTasks, entry };
    });

    for (const task of result.createdTasks) {
      this.boardGateway.emitToBoard(boardId, "task:created", task);
    }
    this.emit(boardId, "activity:new", result.entry);

    return result.createdTasks;
  }
}
