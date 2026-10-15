import { cn } from "@/lib/utils";

const TONES = {
  /** Solid teal: something happening now. */
  solid: "bg-primary text-primary-foreground",
  primary: "bg-primary-tint text-primary-strong",
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-destructive-tint text-destructive",
} as const;

export type PillTone = keyof typeof TONES;

/**
 * A status label on an opaque pill with a dot (design-guidelines §8.3). The label
 * carries the meaning; color and the dot only reinforce it. Opaque backgrounds keep
 * the text contrast intact over photos.
 */
export function StatusPill({
  tone,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & { tone: PillTone }) {
  return (
    <span
      data-slot="status-pill"
      className={cn(
        "inline-flex h-6 w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold whitespace-nowrap",
        TONES[tone],
        className,
      )}
      {...props}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}
