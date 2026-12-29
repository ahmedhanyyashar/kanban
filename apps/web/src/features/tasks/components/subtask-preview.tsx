import { ArrowLeft } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@repo/ui/components/button";

import { SuggestionList } from "@/features/ai/components/suggestion-list";
import type { TaskSuggestion } from "@/features/ai/lib/generate-form";

type SubtaskPreviewProps = {
  subtasks: TaskSuggestion[];
  columnTitle: string | undefined;
  adding: boolean;
  onAdd: (subtasks: TaskSuggestion[]) => void;
  /** Leaves the drafts and shows the task again. */
  onBack: () => void;
};

/** The breakdown's drafts, shown in place of the task until the person adds them or goes back. */
export function SubtaskPreview({
  subtasks,
  columnTitle,
  adding,
  onAdd,
  onBack,
}: SubtaskPreviewProps) {
  const preview = useRef<HTMLElement>(null);
  // the button that asked for the drafts is hidden now, so the focus moves to what replaced it
  useEffect(() => preview.current?.focus(), []);

  return (
    <section
      ref={preview}
      tabIndex={-1}
      aria-label="Suggested subtasks"
      className="flex flex-col gap-3 outline-none"
    >
      <p className="text-muted-foreground">
        Nothing is saved until you add it.
      </p>
      <SuggestionList
        tasks={subtasks}
        columnTitle={columnTitle}
        disabled={adding}
        onAdd={onAdd}
      />
      <Button
        variant="ghost"
        className="self-start"
        onClick={onBack}
        disabled={adding}
      >
        <ArrowLeft /> Back to task
      </Button>
    </section>
  );
}
