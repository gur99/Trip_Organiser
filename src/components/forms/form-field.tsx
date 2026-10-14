import { CircleAlert, type LucideIcon } from "lucide-react";
import { useId } from "react";

import { controlClasses, Input } from "@/components/ui/input";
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
      <Label htmlFor={id} className="font-semibold">
        {label}
      </Label>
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
        <p
          id={errorId}
          className="flex items-start gap-1.5 text-sm text-destructive"
        >
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

/**
 * A control with a decorative icon on its start side (and optionally a control on
 * its end side). Left-to-right fields such as email and password keep their own
 * direction in Hebrew, so the icon follows the field, not the page; a field whose
 * direction follows its content gets room on both sides.
 */
export function IconControl({
  icon: Icon,
  dir,
  end,
  children,
}: {
  icon: LucideIcon;
  dir?: string;
  end?: React.ReactNode;
  children: (paddingClass: string) => React.ReactNode;
}) {
  const fixed = dir === "ltr" || dir === "rtl";
  const padding = fixed ? cn("ps-10", end && "pe-12") : "px-10";
  return (
    <div className="relative" dir={fixed ? dir : undefined}>
      <Icon
        aria-hidden
        className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
      />
      {children(padding)}
      {end ? <div className="absolute end-0 top-0">{end}</div> : null}
    </div>
  );
}

type FormFieldProps = Omit<React.ComponentProps<typeof Input>, "id"> &
  FieldProps & { icon?: LucideIcon };

export function FormField({
  label,
  hint,
  error,
  className,
  icon,
  ...inputProps
}: FormFieldProps) {
  return (
    <FieldShell
      label={label}
      hint={error ? undefined : hint}
      error={error}
      className={className}
    >
      {(control) =>
        icon ? (
          <IconControl icon={icon} dir={inputProps.dir}>
            {(padding) => (
              <Input {...control} className={padding} {...inputProps} />
            )}
          </IconControl>
        ) : (
          <Input {...control} {...inputProps} />
        )
      }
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
      {(control) => <Textarea {...control} {...textareaProps} />}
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
          className={cn(controlClasses, "h-11 px-3")}
          {...selectProps}
        >
          {children}
        </select>
      )}
    </FieldShell>
  );
}
