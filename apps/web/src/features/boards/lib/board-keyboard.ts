import { type KeyboardCoordinateGetter } from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";

/** The column next to `current` in the given direction; the same column at either end. */
export function adjacentColumn(
  columnIds: string[],
  current: string,
  direction: "left" | "right",
): string {
  const at = columnIds.indexOf(current);
  if (at === -1) return current;
  const next = at + (direction === "right" ? 1 : -1);
  return columnIds[next] ?? current;
}

/**
 * Keyboard moves for the board: left and right step one column at a time, up and down step through
 * the tasks of a column. The library's own getter picks the nearest box to the right or left, which
 * skips a column or stays put when the boxes overlap.
 */
export function boardKeyboardCoordinates(
  columnIds: string[],
  columnOf: (id: string) => string | undefined,
): KeyboardCoordinateGetter {
  return (event, args) => {
    const left = event.code === "ArrowLeft";
    if (!left && event.code !== "ArrowRight")
      return sortableKeyboardCoordinates(event, args);
    event.preventDefault();
    const { active, over, droppableRects } = args.context;
    const from = over?.id ?? active?.id;
    if (from === undefined) return undefined;
    const id = String(from);
    const current = columnIds.includes(id) ? id : columnOf(id);
    if (!current) return undefined;
    const target = adjacentColumn(columnIds, current, left ? "left" : "right");
    if (target === current) return undefined;
    const rect = droppableRects.get(target);
    return rect ? { x: rect.left, y: rect.top } : undefined;
  };
}
