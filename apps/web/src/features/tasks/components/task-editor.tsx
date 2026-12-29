import { useSuggestions } from "@/features/ai/hooks/use-suggestions";
import type { TaskSuggestion } from "@/features/ai/lib/generate-form";

import { SubtaskPreview } from "./subtask-preview";
import { TaskForm, type TaskFormProps } from "./task-form";

type TaskEditorProps = Omit<TaskFormProps, "onBreakdown"> & {
  /** Drafts subtasks and saves nothing; null when that failed, and the form stays to retry. */
  onBreakdown: (taskId: string) => Promise<TaskSuggestion[] | null>;
  /** Saves the drafts the person chose. */
  onAddSubtasks: (
    subtasks: TaskSuggestion[],
    columnId: string,
  ) => Promise<void>;
  /** Called once no draft is left to add. */
  onFinished: () => void;
};

/** The task form, and the preview of its breakdown while there is one. */
export function TaskEditor({
  onBreakdown,
  onAddSubtasks,
  onFinished,
  ...form
}: TaskEditorProps) {
  const { task, columns } = form;
  const columnId = task?.columnId ?? form.defaultColumnId;
  const { suggestions, setSuggestions, adding, add } = useSuggestions({
    columnId,
    onAdd: onAddSubtasks,
    onFinished,
  });

  return (
    <>
      {/* hidden, not removed: what was typed is still there on the way back */}
      <div hidden={suggestions !== null}>
        <TaskForm
          {...form}
          onBreakdown={() => {
            if (task) void onBreakdown(task.id).then(setSuggestions);
          }}
        />
      </div>

      {suggestions && (
        <SubtaskPreview
          subtasks={suggestions}
          columnTitle={columns.find((c) => c.id === columnId)?.title}
          adding={adding}
          onAdd={(chosen) => void add(chosen)}
          onBack={() => setSuggestions(null)}
        />
      )}
    </>
  );
}
