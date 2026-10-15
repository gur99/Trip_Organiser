import { cn } from "@/lib/utils";

/**
 * One numbered section of the trip form (design-guidelines §8.4: long forms are
 * split into numbered sections, not a wizard). On the create page each section is
 * a card; inside Trip settings, where the form already sits in a card, sections
 * are separated by dividers instead (cards are never nested).
 */
export function FormSection({
  id,
  number,
  title,
  headingLevel,
  variant,
  aside,
  children,
}: {
  id: string;
  number: number;
  title: string;
  headingLevel: 2 | 3;
  variant: "card" | "plain";
  /** Shown at the end of the title row (for example the trip-length chip). */
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const Heading = `h${headingLevel}` as const;
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "flex flex-col gap-4",
        variant === "card"
          ? "rounded-2xl border bg-card p-4 shadow-soft md:p-6"
          : "border-t pt-5 first:border-t-0 first:pt-0",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading
          id={id}
          className="flex items-center gap-2.5 text-h2 font-semibold"
        >
          <span
            aria-hidden
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-tint text-sm font-bold text-primary-strong tabular-nums"
          >
            {number}
          </span>
          {title}
        </Heading>
        {aside}
      </div>
      {children}
    </section>
  );
}
