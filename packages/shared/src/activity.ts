import { z } from "zod";

/**
 * Every kind of entry a board's activity feed holds: a task is created, edited, moved, reordered or deleted;
 * a column is added, changed or deleted; the board is edited or changes hands; people join, change role, leave
 * or are removed; tasks are generated with AI. The database refuses any other value.
 */
export const ACTIVITY_ACTIONS = [
  "task.created",
  "task.updated",
  "task.moved",
  "task.reordered",
  "task.deleted",
  "ai.generated_tasks",
  "column.created",
  "column.updated",
  "column.deleted",
  "board.updated",
  "board.ownership_transferred",
  "member.added",
  "member.role_updated",
  "member.removed",
  "member.left",
] as const;
export const activityActionSchema = z.enum(ACTIVITY_ACTIONS);
export type ActivityAction = z.infer<typeof activityActionSchema>;
