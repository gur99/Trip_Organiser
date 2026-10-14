import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Icon on a tint circle, a one-line title, one sentence of why it is empty and
 * one action (design-guidelines §10).
 */
export function EmptyState({
  icon: Icon,
  title,
  titleId,
  headingLevel = 2,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  titleId?: string;
  headingLevel?: 1 | 2 | 3;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-12 text-center shadow-soft",
        className,
      )}
    >
      <span
        aria-hidden
        className="relative mb-1 flex size-20 items-center justify-center rounded-full bg-primary-tint text-primary-strong"
      >
        {/* A small coral sun: the only highlight on the screen. */}
        <span className="absolute end-2 top-2 size-3 rounded-full bg-accent-coral-soft" />
        <Icon className="size-9" strokeWidth={1.75} />
      </span>
      <Heading id={titleId} className="text-h2 font-semibold">
        {title}
      </Heading>
      {children ? (
        <div className="max-w-sm text-muted-foreground">{children}</div>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
