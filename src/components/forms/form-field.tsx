import { useId } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface FieldProps {
  label: string;
  hint?: React.ReactNode;
  /** Already-translated error message. */
  error?: string;
  className?: string;
}

interface ControlProps {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

/**
 * Label + control + hint + error, wired together for screen readers
 * (aria-invalid, aria-describedby). The control is rendered by `children`.
 */
export function FieldShell({
  label,
  hint,
  error,
  className,
  children,
}: FieldProps & { children: (control: ControlProps) => React.ReactNode }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
      })}
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type FormFieldProps = Omit<React.ComponentProps<typeof Input>, "id"> &
  FieldProps;

export function FormField({
  label,
  hint,
  error,
  className,
  ...inputProps
}: FormFieldProps) {
  return (
    <FieldShell
      label={label}
      hint={error ? undefined : hint}
      error={error}
      className={className}
    >
      {(control) => <Input {...control} className="h-11" {...inputProps} />}
    </FieldShell>
  );
}

type TextareaFieldProps = Omit<React.ComponentProps<typeof Textarea>, "id"> &
  FieldProps;

export function TextareaField({
  label,
  hint,
  error,
  className,
  ...textareaProps
}: TextareaFieldProps) {
  return (
    <FieldShell
      label={label}
      hint={error ? undefined : hint}
      error={error}
      className={className}
    >
      {(control) => (
        <Textarea {...control} className="min-h-24" {...textareaProps} />
      )}
    </FieldShell>
  );
}

type SelectFieldProps = Omit<React.ComponentProps<"select">, "id"> & FieldProps;

/** A native select: opens the platform picker on phones and works with any keyboard. */
export function SelectField({
  label,
  hint,
  error,
  className,
  children,
  ...selectProps
}: SelectFieldProps) {
  return (
    <FieldShell
      label={label}
      hint={error ? undefined : hint}
      error={error}
      className={className}
    >
      {(control) => (
        <select
          {...control}
          className="h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm"
          {...selectProps}
        >
          {children}
        </select>
      )}
    </FieldShell>
  );
}
