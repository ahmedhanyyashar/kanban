import { useQuery } from "@tanstack/react-query";
import { useQueryState } from "nuqs";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  useBoardSummary,
  useBreakdownTask,
  useGenerateTasks,
} from "@/features/ai/hooks/use-ai";
import type { TaskSuggestion } from "@/features/ai/lib/generate-form";
import { getActivities } from "@/features/boards/api/boards";
import { useTaskFilters } from "@/features/boards/hooks/use-task-filters";
import { filterTasks } from "@/features/boards/lib/filter-tasks";
import { useTaskMutations } from "@/features/tasks/hooks/use-task-mutations";
import type { TaskInput } from "@/features/tasks/lib/task-form";
import { errorMessage } from "@/lib/error-message";
import { boardKeys } from "@/lib/query-keys";

import { useBoardRealtime } from "./use-board-realtime";
import {
  useBoard,
  useDeleteBoard,
  useLeaveBoard,
  useTransferBoard,
  useUpdateBoard,
} from "./use-boards";
import { useColumnMutations } from "./use-column-mutations";
import { useMemberMutations, type InvitableRole } from "./use-member-mutations";
import { useTaskFocus } from "./use-task-focus";

/** Which dialog is open, and for what. At most one is. */
export type BoardDialog =
  | { kind: "task"; taskId: string | null; columnId: string }
  | { kind: "ai"; columnId: string }
  | { kind: "summary" }
  | { kind: "members" }
  | { kind: "activity" }
  | { kind: "addColumn" }
  | { kind: "edit" }
  | { kind: "deleteBoard" }
  | { kind: "leaveBoard" };

/** Everything the board page shows and does: the board, its live updates, filters, dialogs and actions. */
export function useBoardPage(boardId: string) {
  const board = useBoard(boardId);
  const { others, online } = useBoardRealtime(boardId);
  const taskMutations = useTaskMutations(boardId);
  const columnMutations = useColumnMutations(boardId);
  const memberMutations = useMemberMutations(boardId);
  const updateBoard = useUpdateBoard(boardId);
  const deleteBoard = useDeleteBoard(boardId);
  const leaveBoard = useLeaveBoard(boardId);
  const transferBoard = useTransferBoard(boardId);
  const generate = useGenerateTasks(boardId);
  const breakdown = useBreakdownTask(boardId);

  // An open task is kept in the address (`?task=`), so a link to it opens it and a reload keeps it.
  const [openTaskId, setOpenTaskId] = useQueryState("task");
  const [otherDialog, setOtherDialog] = useState<BoardDialog | null>(null);
  const linkedTask = openTaskId
    ? board.data?.tasks.find((t) => t.id === openTaskId)
    : undefined;
  const dialog: BoardDialog | null = linkedTask
    ? { kind: "task", taskId: linkedTask.id, columnId: linkedTask.columnId }
    : otherDialog;
  const setDialog = (next: BoardDialog | null) => {
    if (next?.kind === "task" && next.taskId) {
      setOtherDialog(null);
      void setOpenTaskId(next.taskId);
      return;
    }
    setOtherDialog(next);
    if (openTaskId) void setOpenTaskId(null);
  };
  const closeDialog = () => setDialog(null);

  const { filters, changeFilters, params } = useTaskFilters();

  const tasks = board.data?.tasks;
  const visibleTasks = useMemo(
    () => filterTasks(tasks ?? [], filters),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the filters are these three values
    [tasks, params.q, params.priority, params.assignee],
  );

  const highlightedTaskId = useTaskFocus(tasks);

  const summary = useBoardSummary(boardId, dialog?.kind === "summary");
  const summaryOpen = dialog?.kind === "summary";
  useEffect(() => {
    // only while it was asked for: a failure kept in the cache must not be reported again on a later visit
    if (!summaryOpen || !summary.isError) return;
    toast.error(
      errorMessage(summary.error, "The summary could not be written."),
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- closes the dialog when its request fails
    setOtherDialog(null);
  }, [summaryOpen, summary.isError, summary.error]);

  const activities = useQuery({
    queryKey: boardKeys.activities(boardId),
    queryFn: () => getActivities(boardId),
    enabled: dialog?.kind === "activity",
  });

  const editing =
    dialog?.kind === "task" && dialog.taskId
      ? (tasks?.find((t) => t.id === dialog.taskId) ?? null)
      : null;

  /** Creates the task, or saves the changes to the one being edited. Rejects for the form to report. */
  const saveTask = async (input: TaskInput) => {
    if (editing)
      await taskMutations.update.mutateAsync({
        taskId: editing.id,
        body: {
          title: input.title,
          description: input.description,
          priority: input.priority,
          dueDate: input.dueDate,
          assigneeId: input.assigneeId,
        },
      });
    else await taskMutations.create.mutateAsync(input);
  };

  /** Adds tasks one after another, so each lands after the last in its column. */
  const addTasks = async (
    columnId: string,
    drafts: Pick<TaskSuggestion, "title" | "description" | "priority">[],
  ) => {
    for (const draft of drafts)
      await taskMutations.create.mutateAsync({ columnId, ...draft });
  };

  /** Adds the subtasks beside the task; true once they are in, so the caller can close what it was in. */
  const breakDown = async (taskId: string) => {
    const task = tasks?.find((t) => t.id === taskId);
    if (!task) return false;
    try {
      const subtasks = await breakdown.mutateAsync(taskId);
      await addTasks(task.columnId, subtasks);
      toast.success(`Added ${subtasks.length} subtasks`);
      return true;
    } catch (error) {
      toast.error(errorMessage(error, "The task could not be broken down."));
      return false;
    }
  };

  return {
    board,
    others,
    online,
    dialog,
    setDialog,
    closeDialog,
    filters,
    changeFilters,
    visibleTasks,
    highlightedTaskId,
    editing,
    summary: summary.data,
    activities: activities.data,
    activitiesFailed: activities.isError,
    retryActivities: () => void activities.refetch(),
    moveTask: (taskId: string, columnId: string, position: number) =>
      taskMutations.move.mutate({ taskId, columnId, position }),
    deleteTask: (taskId: string) => taskMutations.remove.mutate(taskId),
    saveTask,
    breakDown,
    breakingDown: breakdown.isPending,
    generateTasks: generate.mutateAsync,
    addTasks,
    saveBoard: async (input: {
      title: string;
      description?: string;
      color: string;
    }) => {
      await updateBoard.mutateAsync({
        title: input.title,
        description: input.description ?? "",
        color: input.color,
      });
    },
    removeBoard: async () => {
      try {
        await deleteBoard.mutateAsync();
        toast.success("Board deleted");
        return true;
      } catch (error) {
        toast.error(errorMessage(error, "The board could not be deleted."));
        return false;
      }
    },
    leaveBoard: async () => {
      try {
        await leaveBoard.mutateAsync();
        toast.success("You left the board");
        return true;
      } catch (error) {
        toast.error(errorMessage(error, "You could not leave the board."));
        return false;
      }
    },
    transferBoard: async (userId: string) => {
      try {
        await transferBoard.mutateAsync(userId);
        toast.success("Ownership transferred");
      } catch (error) {
        toast.error(errorMessage(error, "The board could not be transferred."));
      }
    },
    addColumn: async (title: string) => {
      await columnMutations.create.mutateAsync({ title });
    },
    renameColumn: (columnId: string, title: string) =>
      columnMutations.rename.mutate({ columnId, title }),
    setColumnDone: (columnId: string, isDone: boolean) =>
      columnMutations.setDone.mutate({ columnId, isDone }),
    deleteColumn: (columnId: string) => columnMutations.remove.mutate(columnId),
    invite: async (email: string, role: InvitableRole) => {
      const member = await memberMutations.invite.mutateAsync({ email, role });
      return { email: member.email };
    },
    changeRole: (email: string, role: InvitableRole) =>
      memberMutations.changeRole.mutate({ email, role }),
    removeMember: (userId: string) => memberMutations.remove.mutate(userId),
  };
}
