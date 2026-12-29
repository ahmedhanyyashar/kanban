import { useState } from "react";
import { toast } from "sonner";

import type { TaskSuggestion } from "@/features/ai/lib/generate-form";
import { errorMessage } from "@/lib/error-message";

type UseSuggestionsOptions = {
  columnId: string;
  /** Saves one task that was shown. */
  onAdd: (task: TaskSuggestion, columnId: string) => Promise<void>;
  /** Called once no suggestion is left to add. */
  onFinished: () => void;
};

/** The drafts on screen: nothing is saved until the person adds one, or all of them. */
export function useSuggestions({
  columnId,
  onAdd,
  onFinished,
}: UseSuggestionsOptions) {
  const [suggestions, setSuggestions] = useState<TaskSuggestion[] | null>(null);
  const [adding, setAdding] = useState(false);

  /** Adds the chosen suggestions; the rest stay for the person to add, or to leave. */
  async function add(chosen: TaskSuggestion[]) {
    if (!suggestions || chosen.length === 0) return;
    setAdding(true);
    let left = suggestions;
    try {
      // one at a time, so each lands after the last, and a saved draft leaves the list at once:
      // after a failure only the unsaved ones are there to add again
      for (const task of chosen) {
        await onAdd(task, columnId);
        left = left.filter((other) => other !== task);
        setSuggestions(left);
      }
      toast.success(
        chosen.length === 1 ? "Added 1 task" : `Added ${chosen.length} tasks`,
      );
      if (left.length === 0) onFinished();
    } catch (error) {
      toast.error(errorMessage(error, "Could not add the tasks. Try again."));
    } finally {
      setAdding(false);
    }
  }

  return { suggestions, setSuggestions, adding, add };
}
