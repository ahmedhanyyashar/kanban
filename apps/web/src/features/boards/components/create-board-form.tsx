import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";
import { DialogClose, DialogFooter } from "@repo/ui/components/dialog";
import { FieldGroup, FieldLegend, FieldSet } from "@repo/ui/components/field";

import { TextField } from "@/components/text-field";
import {
  BOARD_COLORS,
  boardFormSchema,
  emptyBoardForm,
  toBoardInput,
  type BoardFormValues,
  type BoardInput,
} from "@/features/boards/lib/board-form";
import { errorMessage } from "@/lib/error-message";

type CreateBoardFormProps = {
  /** Rejects with the reason when the board could not be created. */
  onCreate: (input: BoardInput) => Promise<void>;
  /** What the fields start with; empty for a new board. */
  initial?: BoardFormValues;
  submitLabel?: string;
  successMessage?: string;
  failureMessage?: string;
};

export function CreateBoardForm({
  onCreate,
  initial = emptyBoardForm,
  submitLabel = "Create board",
  successMessage = "Board created",
  failureMessage = "The board could not be created.",
}: CreateBoardFormProps) {
  const form = useForm<BoardFormValues>({
    resolver: zodResolver(boardFormSchema),
    defaultValues: initial,
  });

  async function submit(values: BoardFormValues) {
    try {
      await onCreate(toBoardInput(values));
      toast.success(successMessage);
    } catch (error) {
      toast.error(errorMessage(error, failureMessage));
    }
  }

  return (
    <form
      onSubmit={(event) => void form.handleSubmit(submit)(event)}
      noValidate
    >
      <FieldGroup>
        <TextField
          control={form.control}
          name="title"
          label="Board name"
          placeholder="Product Roadmap"
          required={true}
        />
        <TextField
          control={form.control}
          name="description"
          label="Description (optional)"
          rows={3}
          placeholder="What is this board about?"
        />
        <Controller
          name="color"
          control={form.control}
          render={({ field }) => (
            // native radios: arrow keys, one tab stop and the selected state come for free
            <FieldSet>
              <FieldLegend variant="label">Accent colour</FieldLegend>
              <div className="flex gap-2">
                {BOARD_COLORS.map((color) => (
                  <label key={color.value} className="cursor-pointer">
                    <input
                      type="radio"
                      name={field.name}
                      value={color.value}
                      checked={field.value === color.value}
                      onChange={() => field.onChange(color.value)}
                      onBlur={field.onBlur}
                      className="peer sr-only"
                    />
                    <span className="sr-only">{color.name}</span>
                    <span
                      aria-hidden
                      className="block size-7 rounded-full transition-transform hover:scale-110 peer-checked:ring-2 peer-checked:ring-foreground/70 peer-checked:ring-offset-2 peer-checked:ring-offset-background peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background"
                      style={{ backgroundColor: color.value }}
                    />
                  </label>
                ))}
              </div>
            </FieldSet>
          )}
        />

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="ghost" />}>
            Cancel
          </DialogClose>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {submitLabel}
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  );
}
