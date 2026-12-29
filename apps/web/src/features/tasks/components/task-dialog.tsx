import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";

import type { TaskSuggestion } from "@/features/ai/lib/generate-form";
import type { TaskInput, TaskToEdit } from "@/features/tasks/lib/task-form";

import { TaskEditor } from "./task-editor";

type TaskDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The task being edited, or null to create one. */
  task: TaskToEdit | null;
  /** The column a new task starts in. */
  defaultColumnId: string;
  columns: { id: string; title: string }[];
  members: { id: string; name: string }[];
  /** Create or update, as the caller decides. Rejecting keeps the dialog open. */
  onSubmit: (input: TaskInput) => Promise<void>;
  onDelete: (taskId: string) => void;
  /** Drafts subtasks to preview, saving nothing; null when that failed. */
  onBreakdown: (taskId: string) => Promise<TaskSuggestion[] | null>;
  /** Saves the subtasks the person accepted from the preview. */
  onAddSubtasks: (
    subtasks: TaskSuggestion[],
    columnId: string,
  ) => Promise<void>;
  breakingDown: boolean;
};

export function TaskDialog({
  open,
  onOpenChange,
  task,
  defaultColumnId,
  columns,
  members,
  onSubmit,
  onDelete,
  onBreakdown,
  onAddSubtasks,
  breakingDown,
}: TaskDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{task ? "Edit task" : "New task"}</DialogTitle>
          <DialogDescription>
            {task
              ? "Change the details of this task."
              : "Add a task to this board."}
          </DialogDescription>
        </DialogHeader>
        {/* the form is rebuilt per task, so it always starts from that task's values */}
        <TaskEditor
          key={task?.id ?? "new"}
          task={task}
          defaultColumnId={defaultColumnId}
          columns={columns}
          members={members}
          onSubmit={async (input) => {
            await onSubmit(input);
            onOpenChange(false);
          }}
          onDelete={() => {
            if (!task) return;
            onDelete(task.id);
            onOpenChange(false);
          }}
          onBreakdown={onBreakdown}
          onAddSubtasks={onAddSubtasks}
          onFinished={() => onOpenChange(false)}
          breakingDown={breakingDown}
        />
      </DialogContent>
    </Dialog>
  );
}
