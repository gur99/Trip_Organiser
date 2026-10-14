import {
  Car,
  Compass,
  Footprints,
  Luggage,
  type LucideIcon,
  Tent,
  TreePalm,
} from "lucide-react";

import { cn } from "@/lib/utils";

import type { TripType } from "../schemas";

export const TYPE_ICONS: Record<TripType | "none", LucideIcon> = {
  camping: Tent,
  hiking: Footprints,
  vacation: TreePalm,
  road_trip: Car,
  custom: Compass,
  none: Luggage,
};

/**
 * A trip's cover photo, or a branded fallback when it has none: a golden-hour
 * gradient in the trip type's hue, a soft sun, layered hills and the type's icon.
 *
 * The photo comes from private, short-lived signed URLs, so it must not go through
 * the Next.js image optimizer (which would cache it on the server). Instead the
 * browser picks between the two stored sizes (400 px thumbnail, 1600 px cover) with
 * srcset, so cards stay sharp on high-density screens. Photos are never mirrored.
 */
export function TripCover({
  tripType,
  thumbUrl,
  coverUrl,
  sizes,
  alt = "",
  eager = false,
  className,
}: {
  tripType: TripType | null;
  thumbUrl?: string;
  coverUrl?: string;
  sizes: string;
  alt?: string;
  eager?: boolean;
  className?: string;
}) {
  const src = thumbUrl ?? coverUrl;
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        srcSet={
          thumbUrl && coverUrl
            ? `${thumbUrl} 400w, ${coverUrl} 1600w`
            : undefined
        }
        sizes={sizes}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
        className={cn("size-full bg-muted object-cover", className)}
      />
    );
  }

  const type = tripType ?? "none";
  const Icon = TYPE_ICONS[type];
  return (
    <div
      data-type={type}
      data-testid="cover-fallback"
      className={cn(
        "cover-fallback relative flex size-full items-center justify-center overflow-hidden",
        className,
      )}
    >
      {/* Two layers of hills; decorative, mirrored with the page like other decoration. */}
      <svg
        aria-hidden
        viewBox="0 0 400 120"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-2/5 w-full rtl:-scale-x-100"
      >
        <path
          d="M0 70 C70 30 130 30 200 62 S330 96 400 46 V120 H0Z"
          className="fill-white/20"
        />
        <path
          d="M0 96 C90 64 170 70 240 90 S350 112 400 84 V120 H0Z"
          className="fill-white/25"
        />
      </svg>
      <Icon
        aria-hidden
        strokeWidth={1.5}
        className="relative size-12 text-white drop-shadow-sm"
      />
    </div>
  );
}
