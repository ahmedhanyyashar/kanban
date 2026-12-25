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

export const taskResponseSchema = z.object({ task });

export const columnResponseSchema = z.object({ column });

export const boardResponseSchema = z.object({ board });

/** What a route that only confirms answers: `{ success: true }` (the shared contract). */
export { doneSchema } from "@repo/shared/contracts/board";

/** What an invite answers: the address typed and the role given. */
export const inviteResponseSchema = z.object({
  member: z.looseObject({ email: z.string(), role: z.string() }),
});

const suggestion = z.object({
  title: z.string(),
  description: z.string(),
  priority: z.enum(["low", "medium", "high", "urgent"]),
});

const stringList = z.array(z.string());

export const generateTasksSchema = z.discriminatedUnion("persisted", [
  z.object({ persisted: z.literal(false), tasks: z.array(suggestion) }),
  z.object({ persisted: z.literal(true), tasks: z.array(task) }),
]);

export const subtasksSchema = z.object({ subtasks: z.array(suggestion) });

export const summarySchema = z.object({
  summary: z.object({
    headline: z.string(),
    completed: stringList,
    inProgress: stringList,
    risks: stringList,
    recommendations: stringList,
  }),
});
