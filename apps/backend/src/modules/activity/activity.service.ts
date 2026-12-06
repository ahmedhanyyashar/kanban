import { Injectable } from "@nestjs/common";

import type { Prisma } from "@/generated/prisma/client";
import { PrismaService } from "@/lib/database/prisma.service.js";

import { type ActivityEvent, describeActivity } from "./activity.events.js";

const author = { select: { id: true, name: true, image: true } } as const;

/** The one owner of the activity feed: entries are written and read here, by every module that has news. */
@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  /** Writes an entry inside the caller's transaction, so it exists only if the change it tells of does. */
  record(
    tx: Prisma.TransactionClient,
    boardId: string,
    actor: { id: string; name: string },
    event: ActivityEvent,
  ) {
    const { action, message, metadata } = describeActivity(actor.name, event);
    return tx.activity.create({
      data: { boardId, userId: actor.id, action, message, metadata },
      include: { user: author },
    });
  }

  async list(boardId: string, limit: number) {
    const activities = await this.prisma.activity.findMany({
      where: { boardId },
      include: { user: author },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: limit,
    });
    return { activities };
  }
}
