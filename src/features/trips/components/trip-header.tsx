import { CalendarDays, ChevronLeft, MapPin, Pencil } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import type { TripStatus } from "@/domain/trip-status";

import type { Trip } from "../queries";
import { TYPE_ICONS, TripCover } from "./trip-cover";
import { TripDateRange, TripStatusBadge } from "./trip-display";

function BackLink() {
  const t = useTranslations("trip");
  return (
    <Link
      href="/"
      className="inline-flex min-h-11 items-center gap-1 self-start rounded-lg pe-2 text-sm font-medium text-muted-foreground focus-ring hover:text-foreground"
    >
      <ChevronLeft aria-hidden className="size-4 rtl:-scale-x-100" />
      {t("back")}
    </Link>
  );
}

function TripMeta({ trip }: { trip: Trip }) {
  return (
    <>
      {trip.destination ? (
        <span className="flex min-w-0 items-center gap-1.5">
          <MapPin aria-hidden className="size-4 shrink-0" />
          <bdi dir="auto" className="min-w-0 wrap-anywhere">
            {trip.destination}
          </bdi>
        </span>
      ) : null}
      <span className="flex items-center gap-1.5">
        <CalendarDays aria-hidden className="size-4 shrink-0" />
        <TripDateRange startDate={trip.startDate} endDate={trip.endDate} />
      </span>
    </>
  );
}

/**
 * The Overview's photo hero (design-guidelines §8.2): the cover or the type's
 * gradient, rounded, with the name, status, destination and dates on a text scrim
 * (>= 72 % ink under every line). Owners get an "Edit trip" chip linking to
 * Settings. It scrolls away; only the section tabs stick.
 */
export function TripHero({
  trip,
  status,
  coverUrl,
}: {
  trip: Trip;
  status: TripStatus;
  coverUrl: string | null;
}) {
  const t = useTranslations("trip");

  return (
    <header className="flex flex-col gap-3">
      <BackLink />
      <div className="relative isolate flex min-h-60 flex-col justify-between overflow-hidden rounded-3xl bg-primary-strong shadow-soft sm:min-h-72 lg:min-h-80">
        <TripCover
          tripType={trip.tripType}
          coverUrl={coverUrl ?? undefined}
          sizes="(min-width: 1152px) 72rem, 100vw"
          alt={coverUrl ? t("coverAlt", { name: trip.name }) : ""}
          eager
          className="absolute inset-0 -z-10"
        />
        <div className="flex justify-end p-4 sm:p-6">
          {trip.myRole === "owner" ? (
            <Link
              href={`/trips/${trip.id}/settings`}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-card px-4 text-sm font-semibold text-primary-strong shadow-raised focus-ring hover:bg-primary-tint"
            >
              <Pencil aria-hidden className="size-4" />
              {t("edit")}
            </Link>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 scrim-text px-4 pt-14 pb-4 text-white sm:px-6 sm:pb-6 lg:px-8 lg:pb-8">
          <TripStatusBadge status={status} className="self-start" />
          <h1
            dir="auto"
            className="text-start text-display font-bold wrap-anywhere lg:text-display-lg"
          >
            {trip.name}
          </h1>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm sm:text-base">
            <TripMeta trip={trip} />
          </p>
        </div>
      </div>
    </header>
  );
}

/**
 * The header of the functional sections (equipment, map, tasks, participants,
 * settings): no photography there (design-guidelines §9), just the trip's type
 * icon, name, status, destination and dates.
 */
export function TripTitleBar({
  trip,
  status,
}: {
  trip: Trip;
  status: TripStatus;
}) {
  const Icon = TYPE_ICONS[trip.tripType ?? "none"];
  return (
    <header className="flex flex-col gap-2">
      <BackLink />
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          data-type={trip.tripType ?? "none"}
          className="cover-fallback flex size-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-soft"
        >
          <Icon className="size-6" strokeWidth={1.75} />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1
              dir="auto"
              className="min-w-0 text-start text-h1 font-bold wrap-anywhere"
            >
              {trip.name}
            </h1>
            <TripStatusBadge status={status} />
          </div>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <TripMeta trip={trip} />
          </p>
        </div>
      </div>
    </header>
  );
}
