/**
 * Every entry in a board's activity feed: what happened, and the one sentence that tells it. A new kind or a
 * new wording is made here and nowhere else.
 */
export type ActivityEvent =
  | { action: "task.created"; taskId: string; title: string }
  | {
      action: "task.moved";
      taskId: string;
      title: string;
      columnId: string;
      columnTitle: string;
    }
  | { action: "task.deleted"; taskId: string; title: string }
  | { action: "ai.generated_tasks"; taskIds: string[] }
  | { action: "member.added"; memberId: string; memberName: string }
  | {
      action: "member.role_updated";
      memberId: string;
      memberName: string;
      role: string;
    }
  | { action: "member.removed"; memberId: string; memberName: string }
  | { action: "member.left"; memberId: string }
  | {
      action: "board.ownership_transferred";
      memberId: string;
      memberName: string;
    };

export interface ActivityEntry {
  action: ActivityEvent["action"];
  message: string;
  metadata: Record<string, string | number | string[]>;
}

/** The stored form of an event, as the person named `actor` made it. */
export function describeActivity(
  actor: string,
  event: ActivityEvent,
): ActivityEntry {
  switch (event.action) {
    case "task.created":
      return {
        action: event.action,
        message: `${actor} created "${event.title}"`,
        metadata: { taskId: event.taskId },
      };
    case "task.moved":
      return {
        action: event.action,
        message: `${actor} moved "${event.title}" to ${event.columnTitle}`,
        metadata: { taskId: event.taskId, columnId: event.columnId },
      };
    case "task.deleted":
      return {
        action: event.action,
        message: `${actor} deleted "${event.title}"`,
        metadata: { taskId: event.taskId },
      };
    case "ai.generated_tasks":
      return {
        action: event.action,
        message: `${actor} generated ${event.taskIds.length} tasks with AI`,
        metadata: { taskIds: event.taskIds, count: event.taskIds.length },
      };
    case "member.added":
      return {
        action: event.action,
        message: `${actor} added ${event.memberName} to the board`,
        metadata: { memberId: event.memberId },
      };
    case "member.role_updated":
      return {
        action: event.action,
        message: `${actor} changed ${event.memberName}'s role to ${event.role}`,
        metadata: { memberId: event.memberId },
      };
    case "member.removed":
      return {
        action: event.action,
        message: `${actor} removed ${event.memberName} from the board`,
        metadata: { memberId: event.memberId },
      };
    case "member.left":
      return {
        action: event.action,
        message: `${actor} left the board`,
        metadata: { memberId: event.memberId },
      };
    case "board.ownership_transferred":
      return {
        action: event.action,
        message: `${actor} made ${event.memberName} the owner of the board`,
        metadata: { memberId: event.memberId },
      };
  }
}
