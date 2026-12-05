import type { BoardDetail, BoardListItem } from "@/features/boards/api/boards";

type Task = BoardDetail["tasks"][number];
type Member = BoardDetail["members"][number];

export type WorkspaceTask = Task & {
  boardTitle: string;
  boardColor: string;
  /** The title of the column the task is in. */
  status: string;
  /** Whether that column is marked as the finished one. */
  done: boolean;
};

export type WorkspaceMember = Member & {
  /** The titles of the boards this person is on, here. */
  boards: string[];
};

/**
 * Every board a person can see, flattened: each task tagged with its board and status, and each
 * person once, with the boards they share. A board whose detail has not loaded is left out.
 */
export function aggregateWorkspace(
  boards: BoardListItem[],
  details: (BoardDetail | undefined)[],
): { tasks: WorkspaceTask[]; members: WorkspaceMember[] } {
  const tasks: WorkspaceTask[] = [];
  const people = new Map<string, WorkspaceMember>();

  boards.forEach((listed, index) => {
    const detail = details[index];
    if (!detail) return;
    const { board } = detail;
    const columns = new Map(detail.columns.map((c) => [c.id, c]));

    for (const task of detail.tasks)
      tasks.push({
        ...task,
        boardTitle: board.title,
        boardColor: listed.color,
        status: columns.get(task.columnId)?.title ?? "",
        done: columns.get(task.columnId)?.isDone ?? false,
      });

    for (const member of detail.members) {
      const known = people.get(member.id);
      if (!known) people.set(member.id, { ...member, boards: [board.title] });
      else if (!known.boards.includes(board.title))
        known.boards.push(board.title);
    }
  });

  return { tasks, members: [...people.values()] };
}
