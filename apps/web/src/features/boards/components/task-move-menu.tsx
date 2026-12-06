import { ArrowRightLeft } from "lucide-react";

import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";

type TaskMoveMenuProps = {
  taskTitle: string;
  /** Where the task is now: it is not offered as a place to move to. */
  columnId: string;
  columns: { id: string; title: string }[];
  /** Moves the task to the end of that column. */
  onMove: (columnId: string) => void;
};

/** Moving a card with one click and one choice, for anyone who cannot or would rather not drag. */
export function TaskMoveMenu({
  taskTitle,
  columnId,
  columns,
  onMove,
}: TaskMoveMenuProps) {
  const targets = columns.filter((column) => column.id !== columnId);
  if (targets.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            title="Move to"
            aria-label={`Move to another column (${taskTitle})`}
            className="absolute top-2 right-2"
          />
        }
      >
        <ArrowRightLeft />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {targets.map((column) => (
          <DropdownMenuItem key={column.id} onClick={() => onMove(column.id)}>
            Move to {column.title}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
