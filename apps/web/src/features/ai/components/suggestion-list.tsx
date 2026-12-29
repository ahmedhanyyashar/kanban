import { Check, Plus } from "lucide-react";

import { Button } from "@repo/ui/components/button";

import { PriorityTag } from "@/components/priority-tag";
import type { TaskSuggestion } from "@/features/ai/lib/generate-form";
import { keyed } from "@/lib/keyed";

type SuggestionListProps = {
  tasks: TaskSuggestion[];
  columnTitle: string | undefined;
  disabled: boolean;
  /** Adds the chosen suggestions (one, or all of them) and leaves the others. */
  onAdd: (tasks: TaskSuggestion[]) => void;
};

export function SuggestionList({
  tasks,
  columnTitle,
  disabled,
  onAdd,
}: SuggestionListProps) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase tabular-nums">
        {tasks.length} suggested tasks
      </h3>
      <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
        {keyed(tasks, (t) => t.title).map(({ key, item: task }) => (
          <li key={key} className="rounded-xl border bg-card p-3.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium">{task.title}</p>
              <div className="flex items-center gap-2">
                <PriorityTag priority={task.priority} />
                <Button
                  variant="outline"
                  size="xs"
                  disabled={disabled}
                  aria-label={`Add "${task.title}" to ${columnTitle ?? "the column"}`}
                  onClick={() => onAdd([task])}
                >
                  <Plus /> Add
                </Button>
              </div>
            </div>
            {task.description && (
              <p className="mt-1 text-xs text-muted-foreground">
                {task.description}
              </p>
            )}
          </li>
        ))}
      </ul>
      <Button
        className="self-end"
        onClick={() => onAdd(tasks)}
        disabled={disabled || tasks.length === 0}
      >
        <Check /> {tasks.length === 1 ? "Add" : "Add all"} to {columnTitle}
      </Button>
    </div>
  );
}
