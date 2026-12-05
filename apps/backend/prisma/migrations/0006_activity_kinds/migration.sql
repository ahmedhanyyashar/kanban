-- The activity feed holds a closed set of kinds; the list is ACTIVITY_ACTIONS in @repo/shared/activity.
-- NOT VALID: new rows are checked, rows that are already there are not, so a populated table cannot fail the migration.
ALTER TABLE "activity" ADD CONSTRAINT "activity_action_check" CHECK ("action" IN ('task.created', 'task.updated', 'task.moved', 'task.reordered', 'task.deleted', 'ai.generated_tasks', 'column.created', 'column.updated', 'column.deleted', 'board.updated', 'board.ownership_transferred', 'member.added', 'member.role_updated', 'member.removed', 'member.left')) NOT VALID;
