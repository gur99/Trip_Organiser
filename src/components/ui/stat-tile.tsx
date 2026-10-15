import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { IconSquare, type IconTone } from "./icon-square";

/**
 * Icon, a big number and a label (design-guidelines §8.2). Pass "—" with an
 * explanatory label when there is no data; never a fake 0 %.
 */
export function StatTile({
  icon,
  tone,
  value,
  label,
  className,
}: {
  icon: LucideIcon;
  tone?: IconTone;
  value: React.ReactNode;
  label: React.ReactNode;
  className?: string;
}) {
  return (
    // Lays out by its own width (container query), not the viewport: stacked
    // when narrow (three in a row on phones and tablets), side by side from 12rem.
    <div data-slot="stat-tile" className={cn("@container h-full", className)}>
      <div className="flex h-full flex-col items-start gap-2 rounded-2xl border bg-card p-3 shadow-soft @min-[12rem]:flex-row @min-[12rem]:items-center @min-[12rem]:gap-3 @min-[12rem]:p-4">
        <IconSquare icon={icon} tone={tone} />
        <div className="flex w-full min-w-0 flex-col">
          <span className="text-numeral font-bold tabular-nums">{value}</span>
          <span className="text-sm break-words text-muted-foreground">
            {label}
          </span>
        </div>
      </div>
    </div>
  );
}
