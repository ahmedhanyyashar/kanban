import { Navigate, useNavigate, useParams } from "react-router";

import { canManageMembers } from "@repo/shared/board-role";
import { ConfirmDeleteDialog } from "@repo/ui/blocks/confirm-delete-dialog";
import { PageHeader } from "@repo/ui/blocks/page-header";
import { Skeleton } from "@repo/ui/components/skeleton";

import { AiGenerateDialog } from "@/features/ai/components/ai-generate-dialog";
import { AiSummaryDialog } from "@/features/ai/components/ai-summary-dialog";
import { ActivitySheet } from "@/features/boards/components/activity-sheet";
import { AddColumnDialog } from "@/features/boards/components/add-column-dialog";
import { BoardActions } from "@/features/boards/components/board-actions";
import { BoardFilters } from "@/features/boards/components/board-filters";
import { BoardUnavailable } from "@/features/boards/components/board-unavailable";
import { EditBoardDialog } from "@/features/boards/components/edit-board-dialog";
import { KanbanBoard } from "@/features/boards/components/kanban-board";
import { MembersDialog } from "@/features/boards/components/members-dialog";
import { useBoardPage } from "@/features/boards/hooks/use-board-page";
import { TaskDialog } from "@/features/tasks/components/task-dialog";
import { usePageTitle } from "@/hooks/use-page-title";
import { APP_HOME } from "@/lib/routes";

export function BoardPage() {
  const { boardId } = useParams();
  if (!boardId) return <Navigate to={APP_HOME} replace />;
  return <BoardContent boardId={boardId} />;
}

function BoardContent({ boardId }: { boardId: string }) {
  const page = useBoardPage(boardId);
  const navigate = useNavigate();
  usePageTitle(page.board.data?.board.title ?? "Board");
  const { data, isPending, isError, error, refetch } = page.board;

  if (isPending)
    return (
      <div role="status" className="flex gap-5 overflow-hidden">
        <span className="sr-only">Loading board</span>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-96 w-[330px] shrink-0" />
        ))}
      </div>
    );

  if (isError)
    return <BoardUnavailable error={error} onRetry={() => void refetch()} />;

  const { board, columns, members, role } = data;
  const { dialog, closeDialog } = page;
  const onOpenChange = (open: boolean) => {
    if (!open) closeDialog();
  };
  const filtering =
    page.filters.q !== "" ||
    page.filters.priority !== null ||
    page.filters.assigneeId !== null;
  const firstColumn = columns[0]?.id ?? "";

  return (
    <div className="-m-4 flex min-h-0 flex-1 flex-col">
      <PageHeader
        title={board.title}
        {...(board.description && { description: board.description })}
        action={
          <BoardActions
            others={page.others}
            onSummary={() => page.setDialog({ kind: "summary" })}
            onMembers={() => page.setDialog({ kind: "members" })}
            onActivity={() => page.setDialog({ kind: "activity" })}
            {...(canManageMembers(role) && {
              onEdit: () => page.setDialog({ kind: "edit" }),
            })}
            {...(role === "owner"
              ? { onDelete: () => page.setDialog({ kind: "deleteBoard" }) }
              : { onLeave: () => page.setDialog({ kind: "leaveBoard" }) })}
          />
        }
      />
      {!page.online && (
        <p
          role="status"
          className="bg-muted text-muted-foreground px-4 py-2 text-sm"
        >
          Reconnecting. What you see may be out of date.
        </p>
      )}
      <div className="pt-4">
        <BoardFilters
          filters={page.filters}
          members={members}
          onChange={page.changeFilters}
        />
      </div>

      {filtering && data.tasks.length > 0 && page.visibleTasks.length === 0 && (
        <p role="status" className="px-6 pt-3 text-sm text-muted-foreground">
          No tasks match these filters. Clear them to see all{" "}
          {data.tasks.length} tasks.
        </p>
      )}

      <div className="min-h-0 flex-1">
        <KanbanBoard
          columns={columns}
          tasks={page.visibleTasks}
          highlightedTaskId={page.highlightedTaskId}
          onTaskClick={(task) =>
            page.setDialog({
              kind: "task",
              taskId: task.id,
              columnId: task.columnId,
            })
          }
          onMoveTask={page.moveTask}
          onAddTask={(columnId) =>
            page.setDialog({ kind: "task", taskId: null, columnId })
          }
          onAiGenerate={(columnId) => page.setDialog({ kind: "ai", columnId })}
          onAddColumn={() => page.setDialog({ kind: "addColumn" })}
          onRenameColumn={page.renameColumn}
          onDeleteColumn={page.deleteColumn}
          onToggleColumnDone={page.setColumnDone}
          filtering={filtering}
          totalTasks={data.tasks.length}
        />
      </div>

      <TaskDialog
        open={dialog?.kind === "task"}
        onOpenChange={onOpenChange}
        task={page.editing}
        defaultColumnId={
          dialog?.kind === "task" ? dialog.columnId : firstColumn
        }
        columns={columns}
        members={members}
        onSubmit={page.saveTask}
        onDelete={page.deleteTask}
        onBreakdown={page.breakDown}
        onAddSubtasks={(tasks, columnId) => page.addTasks(columnId, tasks)}
        breakingDown={page.breakingDown}
      />
      <AiGenerateDialog
        open={dialog?.kind === "ai"}
        onOpenChange={onOpenChange}
        columns={columns}
        defaultColumnId={dialog?.kind === "ai" ? dialog.columnId : firstColumn}
        onGenerate={page.generateTasks}
        onAdd={(tasks, columnId) => page.addTasks(columnId, tasks)}
      />
      <AiSummaryDialog
        open={dialog?.kind === "summary"}
        onOpenChange={onOpenChange}
        summary={page.summary}
      />
      <MembersDialog
        open={dialog?.kind === "members"}
        onOpenChange={onOpenChange}
        members={members}
        canManage={canManageMembers(role)}
        onInvite={page.invite}
        onRemove={page.removeMember}
        onChangeRole={page.changeRole}
        {...(role === "owner" && {
          onTransfer: (userId: string) => void page.transferBoard(userId),
        })}
      />
      <ActivitySheet
        open={dialog?.kind === "activity"}
        onOpenChange={onOpenChange}
        activities={page.activities}
        failed={page.activitiesFailed}
        onRetry={page.retryActivities}
      />
      <EditBoardDialog
        open={dialog?.kind === "edit"}
        onOpenChange={onOpenChange}
        board={board}
        onSave={page.saveBoard}
      />
      <ConfirmDeleteDialog
        open={dialog?.kind === "deleteBoard"}
        onOpenChange={onOpenChange}
        title="Delete this board?"
        description={`"${board.title}", its columns and its tasks will be deleted for good.`}
        confirmLabel="Delete board"
        onConfirm={() =>
          void page.removeBoard().then((deleted) => {
            if (deleted) void navigate(APP_HOME, { replace: true });
          })
        }
      />
      <ConfirmDeleteDialog
        open={dialog?.kind === "leaveBoard"}
        onOpenChange={onOpenChange}
        title="Leave this board?"
        description={`You will lose access to "${board.title}" until someone invites you again.`}
        confirmLabel="Leave board"
        onConfirm={() =>
          void page.leaveBoard().then((left) => {
            if (left) void navigate(APP_HOME, { replace: true });
          })
        }
      />
      <AddColumnDialog
        open={dialog?.kind === "addColumn"}
        onOpenChange={onOpenChange}
        onCreate={page.addColumn}
      />
    </div>
  );
}
