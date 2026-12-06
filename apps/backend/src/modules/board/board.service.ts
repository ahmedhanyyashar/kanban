import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { canManageMembers, type BoardRole } from "@repo/shared/board-role";

import type { Prisma } from "@/generated/prisma/client";
import { PrismaService } from "@/lib/database/prisma.service.js";

import { ActivityService } from "../activity/activity.service.js";

import type {
  AddBoardMemberDto,
  CreateBoardDto,
  UpdateBoardDto,
} from "./board.dto.js";
import { BoardGateway } from "./board.gateway.js";
import type { BoardAccess } from "./board.guard.js";

const DEFAULT_COLUMNS = [
  { title: "Todo", isDone: false },
  { title: "In Progress", isDone: false },
  { title: "Review", isDone: false },
  { title: "Done", isDone: true },
];

const taskInclude = {
  assignee: { select: { id: true, name: true, email: true, image: true } },
} satisfies Prisma.TaskInclude;

/** The reply to an invite: only what the manager typed, so it is the same whether or not the address has an account. */
export function inviteReply(email: string, role: BoardRole) {
  return { member: { email: email.toLowerCase(), role } };
}

@Injectable()
export class BoardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: BoardGateway,
    private readonly activity: ActivityService,
  ) {}

  async listBoards(userId: string) {
    const boards = await this.prisma.board.findMany({
      where: {
        OR: [{ ownerId: userId }, { members: { some: { userId } } }],
      },
      include: {
        _count: {
          select: {
            tasks: true,
            members: true,
          },
        },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    });

    return {
      boards: boards.map((board) => ({
        ...board,
        isOwner: board.ownerId === userId,
        taskCount: board._count.tasks,
        memberCount: board._count.members,
        _count: undefined,
      })),
    };
  }

  async createBoard(userId: string, dto: CreateBoardDto) {
    const board = await this.prisma.$transaction(async (tx) => {
      const createdBoard = await tx.board.create({
        data: {
          title: dto.title,
          description: dto.description || null,
          color: dto.color ?? "#6366f1",
          ownerId: userId,
        },
      });

      // The owner is also a board member, with the owner role.
      await tx.boardMember.create({
        data: {
          boardId: createdBoard.id,
          userId,
          role: "owner",
        },
      });

      await tx.column.createMany({
        data: DEFAULT_COLUMNS.map(({ title, isDone }, index) => ({
          boardId: createdBoard.id,
          title,
          isDone,
          position: (index + 1) * 1000,
        })),
      });

      return createdBoard;
    });

    return { board };
  }

  async getBoard(board: BoardAccess) {
    const result = await this.prisma.board.findUnique({
      where: { id: board.id },
      include: {
        columns: {
          orderBy: [{ position: "asc" }, { id: "asc" }],
        },
        tasks: {
          orderBy: [{ position: "asc" }, { id: "asc" }],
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
        },
        members: {
          orderBy: [{ joinedAt: "asc" }, { userId: "asc" }],
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
              },
            },
          },
        },
      },
    });

    if (!result) {
      throw new NotFoundException("Board not found");
    }

    const { members, ...boardData } = result;

    return {
      board: boardData,
      columns: result.columns,
      tasks: result.tasks,
      members: members.map((member) => ({
        ...member.user,
        role: member.role,
        joinedAt: member.joinedAt,
      })),
      role: board.role,
    };
  }

  async updateBoard(
    board: BoardAccess,
    actor: { id: string; name: string },
    dto: UpdateBoardDto,
  ) {
    const fields = Object.entries({
      title: dto.title,
      description: dto.description,
      color: dto.color,
    })
      .filter(([, value]) => value !== undefined)
      .map(([name]) => name);

    const { updatedBoard, entry } = await this.prisma.$transaction(
      async (tx) => {
        const updated = await tx.board.update({
          where: { id: board.id },
          data: {
            ...(dto.title !== undefined && { title: dto.title }),
            ...(dto.description !== undefined && {
              description: dto.description || null,
            }),
            ...(dto.color !== undefined && { color: dto.color }),
          },
        });
        const recorded = await this.activity.record(tx, board.id, actor, {
          action: "board.updated",
          fields,
        });
        return { updatedBoard: updated, entry: recorded };
      },
    );

    this.gateway.emitToBoard(board.id, "board:updated", updatedBoard);
    this.gateway.emitToBoard(board.id, "activity:new", entry);

    return { board: updatedBoard };
  }

  async deleteBoard(board: BoardAccess) {
    if (board.role !== "owner") {
      throw new ForbiddenException("Only the owner can delete this board");
    }

    await this.prisma.board.delete({
      where: { id: board.id },
    });

    this.gateway.emitToBoard(board.id, "board:deleted", {
      id: board.id,
    });

    return { success: true };
  }

  async addMember(
    board: BoardAccess,
    actorId: string,
    actorName: string,
    dto: AddBoardMemberDto,
  ) {
    this.assertCanManageMembers(board);

    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
      },
    });

    // The answer for an address with no account is the answer for one with an account, so an invite cannot be
    // used to find out who has signed up. Nothing is stored; the person is not added.
    if (!user) return inviteReply(dto.email, dto.role);

    if (user.id === board.ownerId) {
      throw new BadRequestException(
        "The board owner already has the owner role",
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.boardMember.findUnique({
        where: {
          boardId_userId: {
            boardId: board.id,
            userId: user.id,
          },
        },
      });

      const member = await tx.boardMember.upsert({
        where: {
          boardId_userId: {
            boardId: board.id,
            userId: user.id,
          },
        },
        create: {
          boardId: board.id,
          userId: user.id,
          role: dto.role,
        },
        update: {
          role: dto.role,
        },
      });

      // Only log an activity when the membership is new or its role changes.
      const changed = !existing || existing.role !== dto.role;

      const activity = changed
        ? await this.activity.record(
            tx,
            board.id,
            { id: actorId, name: actorName },
            existing
              ? {
                  action: "member.role_updated",
                  memberId: user.id,
                  memberName: user.name,
                  role: dto.role,
                }
              : {
                  action: "member.added",
                  memberId: user.id,
                  memberName: user.name,
                },
          )
        : null;

      return { member, activity };
    });

    if (result.activity) {
      this.gateway.emitToBoard(board.id, "activity:new", result.activity);
    }

    return inviteReply(dto.email, dto.role);
  }

  async removeMember(
    board: BoardAccess,
    actorId: string,
    actorName: string,
    userId: string,
  ) {
    this.assertCanManageMembers(board);

    if (userId === board.ownerId) {
      throw new BadRequestException("Cannot remove the board owner");
    }

    return this.dropMember(board, actorId, actorName, userId, "removed");
  }

  /** A member leaves the board. The owner cannot: ownership is handed over first. */
  async leave(board: BoardAccess, userId: string, userName: string) {
    if (userId === board.ownerId) {
      throw new BadRequestException(
        "Transfer the board to someone else before leaving it",
      );
    }

    return this.dropMember(board, userId, userName, userId, "left");
  }

  private async dropMember(
    board: BoardAccess,
    actorId: string,
    actorName: string,
    userId: string,
    how: "removed" | "left",
  ) {
    let released: Prisma.TaskGetPayload<{ include: typeof taskInclude }>[] = [];
    const activity = await this.prisma.$transaction(async (tx) => {
      const member = await tx.boardMember.findUnique({
        where: { boardId_userId: { boardId: board.id, userId } },
        include: { user: { select: { name: true } } },
      });

      // removing someone who is not on the board changes nothing and logs nothing
      if (!member) return null;

      await tx.boardMember.delete({
        where: { boardId_userId: { boardId: board.id, userId } },
      });

      // a person who is off the board holds none of its tasks
      const assigned = await tx.task.findMany({
        where: { boardId: board.id, assigneeId: userId },
        select: { id: true },
      });
      if (assigned.length > 0) {
        await tx.task.updateMany({
          where: { boardId: board.id, assigneeId: userId },
          data: { assigneeId: null },
        });
        released = await tx.task.findMany({
          where: { id: { in: assigned.map((task) => task.id) } },
          include: taskInclude,
        });
      }

      return this.activity.record(
        tx,
        board.id,
        { id: actorId, name: actorName },
        how === "left"
          ? { action: "member.left", memberId: userId }
          : {
              action: "member.removed",
              memberId: userId,
              memberName: member.user.name,
            },
      );
    });

    await this.gateway.removeUserFromBoard(board.id, userId);
    for (const task of released)
      this.gateway.emitToBoard(board.id, "task:updated", task);
    if (activity) this.gateway.emitToBoard(board.id, "activity:new", activity);

    return { success: true };
  }

  /** The owner hands the board to another member and stays on it as an admin. */
  async transferOwnership(
    board: BoardAccess,
    actorId: string,
    actorName: string,
    userId: string,
  ) {
    if (board.role !== "owner") {
      throw new ForbiddenException("Only the board owner can transfer it");
    }
    if (userId === actorId) {
      throw new BadRequestException("You already own this board");
    }

    const activity = await this.prisma.$transaction(async (tx) => {
      // the board row is locked so two transfers cannot interleave
      await tx.$queryRaw`SELECT 1 FROM "board" WHERE "id" = ${board.id}::uuid FOR UPDATE`;
      const current = await tx.board.findUniqueOrThrow({
        where: { id: board.id },
        select: { ownerId: true },
      });
      if (current.ownerId !== actorId) {
        throw new ForbiddenException("Only the board owner can transfer it");
      }
      const target = await tx.boardMember.findUnique({
        where: { boardId_userId: { boardId: board.id, userId } },
        include: { user: { select: { name: true } } },
      });
      if (!target) {
        throw new BadRequestException("The new owner must be on the board");
      }

      // one owner row at a time: the old one steps down before the new one is set
      await tx.boardMember.update({
        where: { boardId_userId: { boardId: board.id, userId: actorId } },
        data: { role: "admin" },
      });
      await tx.boardMember.update({
        where: { boardId_userId: { boardId: board.id, userId } },
        data: { role: "owner" },
      });
      await tx.board.update({
        where: { id: board.id },
        data: { ownerId: userId },
      });

      return this.activity.record(
        tx,
        board.id,
        { id: actorId, name: actorName },
        {
          action: "board.ownership_transferred",
          memberId: userId,
          memberName: target.user.name,
        },
      );
    });

    this.gateway.emitToBoard(board.id, "activity:new", activity);

    return { success: true };
  }

  private assertCanManageMembers(board: BoardAccess): void {
    if (!canManageMembers(board.role)) {
      throw new ForbiddenException("Only owners or admins can manage members");
    }
  }
}
