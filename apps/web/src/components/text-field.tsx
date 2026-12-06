import type { HTMLInputTypeAttribute, ReactNode } from "react";
import {
  Controller,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form";

import { Field, FieldError, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Textarea } from "@repo/ui/components/textarea";

type TextFieldProps<Values extends FieldValues> = {
  control: Control<Values>;
  name: Path<Values>;
  label: ReactNode;
  type?: HTMLInputTypeAttribute;
  placeholder?: string;
  autoComplete?: string;
  /** Shows a textarea of this many rows instead of an input. */
  rows?: number;
  required?: boolean;
};

/** A labelled text input (or textarea) bound to a form value, with its validation message. */
export function TextField<Values extends FieldValues>({
  control,
  name,
  label,
  type,
  placeholder,
  autoComplete,
  rows,
  required,
}: TextFieldProps<Values>) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
          {rows === undefined ? (
            <Input
              {...field}
              id={field.name}
              type={type}
              placeholder={placeholder}
              autoComplete={autoComplete}
              aria-invalid={fieldState.invalid}
              aria-required={required}
            />
          ) : (
            <Textarea
              {...field}
              id={field.name}
              rows={rows}
              placeholder={placeholder}
              aria-invalid={fieldState.invalid}
              aria-required={required}
            />
          )}
          {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
        </Field>
      )}
    />
  );
}
