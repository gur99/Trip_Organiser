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
    <div
      data-slot="stat-tile"
      className={cn(
        // Narrow (three in a row on phones): icon above the text.
        "flex h-full flex-col items-start gap-2 rounded-2xl border bg-card p-3 shadow-soft sm:flex-row sm:items-center sm:gap-3 md:p-4",
        className,
      )}
    >
      <IconSquare icon={icon} tone={tone} />
      <div className="flex w-full min-w-0 flex-col">
        <span className="text-numeral font-bold tabular-nums">{value}</span>
        <span className="truncate text-sm text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}
