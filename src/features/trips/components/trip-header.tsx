import { ChevronLeft, MapPin, Users } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import type { TripStatus } from "@/domain/trip-status";

import type { Trip } from "../queries";
import { TripDateRange, TripStatusBadge } from "./trip-display";

/** Name, destination, dates, status and cover at the top of every trip section. */
export function TripHeader({
  trip,
  status,
  coverUrl,
}: {
  trip: Trip;
  status: TripStatus;
  coverUrl: string | null;
}) {
  const t = useTranslations("trip");
  const tTrips = useTranslations("trips");

  return (
    <header className="flex flex-col gap-3">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-1 self-start rounded-lg pe-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ChevronLeft aria-hidden className="size-4 rtl:-scale-x-100" />
        {t("back")}
      </Link>

      {coverUrl ? (
        // Private signed URL; see TripCard. Photos are never mirrored in RTL.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={coverUrl}
          alt={t("coverAlt", { name: trip.name })}
          className="aspect-[3/1] w-full rounded-2xl bg-muted object-cover"
        />
      ) : null}

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 dir="auto" className="min-w-0 text-2xl font-semibold break-words">
            {trip.name}
          </h1>
          <TripStatusBadge status={status} />
        </div>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {trip.destination ? (
            <span className="flex min-w-0 items-center gap-1">
              <MapPin aria-hidden className="size-4 shrink-0" />
              <bdi dir="auto">{trip.destination}</bdi>
            </span>
          ) : null}
          <TripDateRange startDate={trip.startDate} endDate={trip.endDate} />
          <span className="flex items-center gap-1">
            <Users aria-hidden className="size-4" />
            {tTrips("card.participants", { count: trip.participantCount })}
          </span>
        </p>
      </div>
    </header>
  );
}
