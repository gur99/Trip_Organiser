import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { IconSquare, type IconTone } from "./icon-square";

/** White surface with a hairline border and a soft shadow on the sand canvas. */
export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "rounded-2xl border bg-card text-card-foreground shadow-soft",
        className,
      )}
      {...props}
    />
  );
}

/**
 * A titled card section: icon square + H2 + an optional end-aligned action, then
 * the content. Labelled by its heading for landmark navigation.
 */
export function SectionCard({
  id,
  title,
  icon,
  tone,
  action,
  description,
  className,
  children,
}: {
  id: string;
  title: string;
  icon: LucideIcon;
  tone?: IconTone;
  action?: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      data-slot="section-card"
      className={cn(
        "flex flex-col gap-4 rounded-2xl border bg-card p-4 text-card-foreground shadow-soft md:p-6",
        className,
      )}
    >
      <header className="flex items-center gap-3">
        <IconSquare icon={icon} tone={tone} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id={id} className="text-h2 font-semibold">
            {title}
          </h2>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
