import { MapPin, Mountain, Users } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import type { TripStatus } from "@/domain/trip-status";

import type { Trip } from "../queries";
import { TripDateRange, TripStatusBadge } from "./trip-display";

/** One dashboard card. The whole card is a single link to the trip workspace. */
export function TripCard({
  trip,
  status,
  thumbUrl,
}: {
  trip: Trip;
  status: TripStatus;
  thumbUrl: string | undefined;
}) {
  const t = useTranslations("trips");

  return (
    <li>
      <Link
        href={`/trips/${trip.id}`}
        data-testid="trip-card"
        className="flex gap-3 rounded-2xl border p-3 transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/10 text-primary">
          {thumbUrl ? (
            // A private, short-lived signed URL: it must not go through the Next.js
            // image optimizer, which would cache the image on the server.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumbUrl} alt="" className="size-full object-cover" />
          ) : (
            <Mountain aria-hidden className="size-8" />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start justify-between gap-2">
            <h3 dir="auto" className="min-w-0 truncate font-medium">
              {trip.name}
            </h3>
            <TripStatusBadge status={status} />
          </div>
          {trip.destination ? (
            <p className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
              <MapPin aria-hidden className="size-4 shrink-0" />
              <bdi dir="auto" className="truncate">
                {trip.destination}
              </bdi>
            </p>
          ) : null}
          <TripDateRange
            startDate={trip.startDate}
            endDate={trip.endDate}
            className="text-sm"
          />
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Users aria-hidden className="size-3.5" />
              {t("card.participants", { count: trip.participantCount })}
            </span>
            <span>{t("card.role", { role: t(`roles.${trip.myRole}`) })}</span>
          </p>
        </div>
      </Link>
    </li>
  );
}
