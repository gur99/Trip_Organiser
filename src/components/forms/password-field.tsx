"use client";

import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Input } from "@/components/ui/input";

import { FieldShell, IconControl } from "./form-field";

type PasswordFieldProps = Omit<
  React.ComponentProps<typeof Input>,
  "id" | "type" | "dir"
> & {
  label: string;
  hint?: React.ReactNode;
  error?: string;
  className?: string;
};

/**
 * A password input with a show/hide toggle. The toggle is a real button with one
 * constant name ("Show password") and aria-pressed for its state, so screen readers
 * announce "Show password, toggle button, pressed" instead of a changing label. The
 * name is visually hidden text rather than aria-label, so it never competes with
 * the field's own label. Showing the password keeps the value, name and autocomplete.
 */
export function PasswordField({
  label,
  hint,
  error,
  className,
  ...inputProps
}: PasswordFieldProps) {
  const t = useTranslations("common");
  const [visible, setVisible] = useState(false);

  return (
    <FieldShell
      label={label}
      hint={error ? undefined : hint}
      error={error}
      className={className}
    >
      {(control) => (
        <IconControl
          icon={LockKeyhole}
          dir="ltr"
          end={
            <button
              type="button"
              aria-pressed={visible}
              aria-controls={control.id}
              data-testid="password-toggle"
              onClick={() => setVisible((current) => !current)}
              className="flex size-11 items-center justify-center rounded-e-lg text-muted-foreground focus-ring transition-colors hover:text-foreground"
            >
              {visible ? (
                <EyeOff aria-hidden className="size-5" />
              ) : (
                <Eye aria-hidden className="size-5" />
              )}
              <span className="sr-only">{t("showPassword")}</span>
            </button>
          }
        >
          {(padding) => (
            <Input
              {...control}
              type={visible ? "text" : "password"}
              dir="ltr"
              // Typed text must not be auto-capitalized or "corrected" when shown.
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className={padding}
              {...inputProps}
            />
          )}
        </IconControl>
      )}
    </FieldShell>
  );
}
