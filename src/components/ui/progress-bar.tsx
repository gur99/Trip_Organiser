import { cn } from "@/lib/utils";

/**
 * A thin progress bar (design-guidelines §8.3): 8 px on the border-colored track,
 * filling from the start side, with the numbers in the visible label. `value` is a
 * fraction in [0, 1]; null means there is nothing to measure (no fake 0 %).
 */
export function ProgressBar({
  value,
  label,
  className,
}: {
  value: number | null;
  /** The accessible name, also shown, e.g. "2 of 4 packed". */
  label: string;
  className?: string;
}) {
  const percent = value === null ? 0 : Math.round(value * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value === null ? undefined : percent}
      data-slot="progress-bar"
      className={cn(
        "h-2 w-full overflow-hidden rounded-full bg-border",
        className,
      )}
    >
      <div
        className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
        // A floor never shows a sliver as "almost done": below 100 % it stays short of the end.
        style={{
          width: `${value !== null && value < 1 ? Math.min(percent, 99) : percent}%`,
        }}
      />
    </div>
  );
}
