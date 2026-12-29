import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Sparkles } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";

import { TextField } from "@/components/text-field";
import { useSuggestions } from "@/features/ai/hooks/use-suggestions";
import {
  generateFormSchema,
  TASK_COUNTS,
  toGenerateInput,
  type GenerateFormValues,
  type GenerateInput,
  type TaskSuggestion,
} from "@/features/ai/lib/generate-form";
import { errorMessage } from "@/lib/error-message";

import { SuggestionList } from "./suggestion-list";

type Option = { value: string; label: string };

type AiGenerateFormProps = {
  columns: { id: string; title: string }[];
  defaultColumnId: string;
  /** Drafts tasks for a goal; saves nothing. */
  onGenerate: (input: GenerateInput) => Promise<TaskSuggestion[]>;
  /** Saves the tasks that were shown. */
  onAdd: (tasks: TaskSuggestion[], columnId: string) => Promise<void>;
  /** Called once no suggestion is left to add. */
  onFinished: () => void;
};

export function AiGenerateForm({
  columns,
  defaultColumnId,
  onGenerate,
  onAdd,
  onFinished,
}: AiGenerateFormProps) {
  const form = useForm<GenerateFormValues>({
    resolver: zodResolver(generateFormSchema),
    defaultValues: { goal: "", count: "6", columnId: defaultColumnId },
  });
  const generating = form.formState.isSubmitting;
  const columnId = useWatch({ control: form.control, name: "columnId" });
  const columnTitle = columns.find((c) => c.id === columnId)?.title;
  const { suggestions, setSuggestions, adding, add } = useSuggestions({
    columnId,
    onAdd,
    onFinished,
  });

  async function generate(values: GenerateFormValues) {
    setSuggestions(null);
    try {
      setSuggestions(await onGenerate(toGenerateInput(values)));
    } catch (error) {
      toast.error(errorMessage(error, "Could not generate tasks. Try again."));
    }
  }

  const counts: Option[] = TASK_COUNTS.map((n) => ({
    value: n,
    label: `${n} tasks`,
  }));
  const columnOptions: Option[] = columns.map((c) => ({
    value: c.id,
    label: c.title,
  }));

  return (
    <div className="flex flex-col gap-5">
      <form
        onSubmit={(event) => void form.handleSubmit(generate)(event)}
        noValidate
      >
        <FieldGroup>
          <TextField
            control={form.control}
            name="goal"
            label="Project goal"
            placeholder="e.g. Build an e-commerce checkout flow"
            required={true}
          />
          <div className="grid grid-cols-2 gap-4">
            <OptionField
              form={form}
              name="count"
              label="Number of tasks"
              options={counts}
            />
            <OptionField
              form={form}
              name="columnId"
              label="Add to column"
              options={columnOptions}
            />
          </div>
          <Button type="submit" disabled={generating || adding}>
            <Sparkles /> {suggestions ? "Regenerate" : "Generate tasks"}
          </Button>
        </FieldGroup>
      </form>

      {/* read out by screen readers; the spinner and the list are the visible side */}
      <p role="status" className="sr-only">
        {generating
          ? "Generating tasks…"
          : suggestions
            ? `${suggestions.length} tasks suggested`
            : ""}
      </p>

      {generating && (
        <div
          aria-hidden
          className="flex items-center justify-center gap-2 py-8 text-muted-foreground"
        >
          <Loader2 className="size-5 animate-spin text-primary" /> Thinking…
        </div>
      )}

      {suggestions && !generating && (
        <SuggestionList
          tasks={suggestions}
          columnTitle={columnTitle}
          disabled={adding}
          onAdd={(chosen) => void add(chosen)}
        />
      )}
    </div>
  );
}

type OptionFieldProps = {
  form: ReturnType<typeof useForm<GenerateFormValues>>;
  name: "count" | "columnId";
  label: string;
  options: Option[];
};

function OptionField({ form, name, label, options }: OptionFieldProps) {
  return (
    <Controller
      name={name}
      control={form.control}
      render={({ field }) => (
        <Field>
          <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
          <Select
            items={options}
            value={field.value}
            onValueChange={(value) => {
              if (value) field.onChange(value);
            }}
          >
            <SelectTrigger
              id={field.name}
              className="w-full"
              onBlur={field.onBlur}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
    />
  );
}
