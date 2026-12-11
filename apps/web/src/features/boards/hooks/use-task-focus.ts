import { useQueryState } from "nuqs";
import { useEffect, useRef, useState } from "react";

/** How long a linked card keeps its outline. */
export const HIGHLIGHT_MS = 600;

/**
 * A link such as `/board/<id>?focus=<taskId>` points at a card without opening it: once the board's
 * tasks are known the address is cleaned (replacing the entry, so Back does not return to it) and the
 * task is marked for a moment. A task that is not on the board is ignored.
 */
export function useTaskFocus(tasks: { id: string }[] | undefined) {
  const [focusId, setFocusId] = useQueryState("focus");
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  /** The id already taken from the address, so a slow address update does not mark it again. */
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!focusId) handled.current = null;
    if (!focusId || !tasks || handled.current === focusId) return;
    handled.current = focusId;
    setHighlightedId(tasks.some((t) => t.id === focusId) ? focusId : null);
    void setFocusId(null, { history: "replace" });
  }, [focusId, tasks, setFocusId]);

  useEffect(() => {
    if (!highlightedId) return;
    const timer = setTimeout(() => setHighlightedId(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlightedId]);

  return highlightedId;
}
