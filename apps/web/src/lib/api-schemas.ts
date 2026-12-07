import { z } from "zod";

/**
 * The parts of an answer the screens read, checked where the answer comes in. They are loose
 * about extra fields (the server may add some) and strict about the ones a screen depends on.
 */
const board = z.looseObject({
  id: z.string(),
  title: z.string(),
  color: z.string(),
  ownerId: z.string(),
});

const column = z.looseObject({
  id: z.string(),
  title: z.string(),
  position: z.number(),
  isDone: z.boolean(),
  boardId: z.string(),
});

const task = z.looseObject({
  id: z.string(),
  title: z.string(),
  position: z.number(),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  columnId: z.string(),
  boardId: z.string(),
});

export const boardListSchema = z.object({
  boards: z.array(
    board.extend({
      isOwner: z.boolean(),
      taskCount: z.number(),
      memberCount: z.number(),
    }),
  ),
});

export const boardDetailSchema = z.object({
  board,
  columns: z.array(column),
  tasks: z.array(task),
  members: z.array(z.looseObject({ id: z.string(), role: z.string() })),
  role: z.enum(["owner", "admin", "member"]),
});

export const activityListSchema = z.object({
  activities: z.array(
    z.looseObject({
      id: z.string(),
      action: z.string(),
      message: z.string(),
      createdAt: z.string(),
    }),
  ),
});
