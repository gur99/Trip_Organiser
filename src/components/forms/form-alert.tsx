import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";

const STYLES = {
  error: {
    icon: CircleAlert,
    className: "border-destructive/25 bg-destructive-tint text-destructive",
  },
  success: {
    icon: CircleCheck,
    className: "border-success/25 bg-success-tint text-success",
  },
  warning: {
    icon: TriangleAlert,
    className: "border-warning/25 bg-warning-tint text-warning",
  },
} as const;

/**
 * Form-level message on a semantic tint (text in the matching strong color, plus an
 * icon so meaning never depends on color). Errors are announced immediately
 * (role="alert"); the others politely (role="status").
 */
export function FormAlert({
  variant,
  children,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "role"> & {
  variant: keyof typeof STYLES;
}) {
  const { icon: Icon, className: tone } = STYLES[variant];
  return (
    <div
      data-slot="form-alert"
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm",
        tone,
        className,
      )}
      {...props}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
