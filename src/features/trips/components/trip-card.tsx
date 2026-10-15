import { CalendarDays, MapPin, Users } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import type { TripStatus } from "@/domain/trip-status";

import type { Trip } from "../queries";
import { TripCover } from "./trip-cover";
import { TripDateRange, TripStatusBadge } from "./trip-display";

/** Approximate width of the card image in the dashboard grid (1 / 2 / 3 columns). */
const CARD_IMAGE_SIZES =
  "(min-width: 1024px) 24rem, (min-width: 640px) 50vw, 100vw";

/**
 * One dashboard card, photo on top (design-guidelines §8.2): 16:9 in one column,
 * 4:3 in the multi-column grid, the status pill over the image. The whole card is a
 * single link to the trip workspace.
 */
export function TripCard({
  trip,
  status,
  thumbUrl,
  coverUrl,
}: {
  trip: Trip;
  status: TripStatus;
  thumbUrl: string | undefined;
  coverUrl: string | undefined;
}) {
  const t = useTranslations("trips");

  return (
    <li className="min-w-0">
      <Link
        href={`/trips/${trip.id}`}
        data-testid="trip-card"
        className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card shadow-soft focus-ring transition-shadow hover:shadow-raised"
      >
        <div className="relative aspect-video overflow-hidden @xl:aspect-[4/3]">
          <TripCover
            tripType={trip.tripType}
            thumbUrl={thumbUrl}
            coverUrl={coverUrl}
            sizes={CARD_IMAGE_SIZES}
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <TripStatusBadge
            status={status}
            className="absolute start-3 top-3 shadow-soft"
          />
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <h3 dir="auto" className="truncate text-start text-h2 font-semibold">
            {trip.name}
          </h3>
          {trip.destination ? (
            <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin aria-hidden className="size-4 shrink-0" />
              <bdi dir="auto" className="truncate">
                {trip.destination}
              </bdi>
            </p>
          ) : null}
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <CalendarDays aria-hidden className="size-4 shrink-0" />
            <TripDateRange startDate={trip.startDate} endDate={trip.endDate} />
          </p>
          <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Users aria-hidden className="size-4" />
              {t("card.participants", { count: trip.participantCount })}
            </span>
            <span aria-hidden>·</span>
            <span>{t("card.role", { role: t(`roles.${trip.myRole}`) })}</span>
          </p>
        </div>
      </Link>
    </li>
  );
}
