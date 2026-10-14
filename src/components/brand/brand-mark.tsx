import { cn } from "@/lib/utils";

/**
 * The Trip Organizer mark (concept under review, M2b decision 1): two peaks and a
 * single wave on a deep-teal tile, with a small coral sun. Original geometry, built
 * to stay legible from a 16 px favicon to a 192 px app icon. Decorative: the
 * product name always appears next to it as text. Never mirrored in RTL.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden
      focusable="false"
      className={cn("size-8 shrink-0", className)}
    >
      <rect width="48" height="48" rx="12" className="fill-primary" />
      <circle cx="34.5" cy="13.5" r="4.25" className="fill-accent-coral-soft" />
      <path
        d="M7.5 32.5 18.25 16.75a1.5 1.5 0 0 1 2.5 0l5.1 7.45 3.4-4.7a1.5 1.5 0 0 1 2.45.05L40.5 32.5Z"
        className="fill-white"
      />
      <path
        d="M8 38.25c3.55-2.75 7.1-2.75 10.67 0s7.1 2.75 10.67 0 7.1-2.75 10.66 0"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        className="stroke-primary-tint"
      />
    </svg>
  );
}
