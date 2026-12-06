import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";

import type {
  BoardFormValues,
  BoardInput,
} from "@/features/boards/lib/board-form";

import { CreateBoardForm } from "./create-board-form";

type EditBoardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  board: { title: string; description: string | null; color: string };
  /** Rejecting keeps the dialog open, with what was typed. */
  onSave: (input: BoardInput) => Promise<void>;
};

export function EditBoardDialog({
  open,
  onOpenChange,
  board,
  onSave,
}: EditBoardDialogProps) {
  const initial: BoardFormValues = {
    title: board.title,
    description: board.description ?? "",
    color: board.color,
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit board</DialogTitle>
          <DialogDescription>
            Change the name, description or accent colour.
          </DialogDescription>
        </DialogHeader>
        <CreateBoardForm
          initial={initial}
          submitLabel="Save changes"
          successMessage="Board updated"
          failureMessage="The board could not be updated."
          onCreate={async (input) => {
            await onSave(input);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
