import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const TONES = {
  primary: "bg-primary-tint text-primary-strong",
  coral: "bg-accent-coral-tint text-accent-coral",
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-destructive-tint text-destructive",
  neutral: "bg-muted text-muted-foreground",
  /* Equipment category hues only (design-guidelines §3.2). */
  sky: "bg-category-sky-tint text-category-sky",
  violet: "bg-category-violet-tint text-category-violet",
  rose: "bg-category-rose-tint text-category-rose",
} as const;

export type IconTone = keyof typeof TONES;

/** A decorative icon on a tinted square (design-guidelines §8.2, §9). */
export function IconSquare({
  icon: Icon,
  tone = "primary",
  size = "default",
  className,
}: {
  icon: LucideIcon;
  tone?: IconTone;
  size?: "default" | "sm";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-xl",
        size === "default" ? "size-10" : "size-8 rounded-lg",
        TONES[tone],
        className,
      )}
    >
      <Icon className={size === "default" ? "size-5" : "size-4"} />
    </span>
  );
}
