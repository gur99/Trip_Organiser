import { ArrowRight, CalendarDays, CalendarClock, MapPin } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import type { TripCountdown } from "@/domain/trip-countdown";
import type { TripStatus } from "@/domain/trip-status";

import type { Trip } from "../queries";
import { TripCover } from "./trip-cover";
import { TripDateRange, TripStatusBadge } from "./trip-display";

/** "Starts in 12 days", "Day 3 of 7", "Last day"… (null once a trip has ended). */
export function CountdownLabel({ countdown }: { countdown: TripCountdown }) {
  const t = useTranslations("trips.countdown");
  switch (countdown.kind) {
    case "startsIn":
      return <>{t("startsIn", { days: countdown.days })}</>;
    case "today":
      return <>{t("today")}</>;
    case "dayOf":
      return <>{t("dayOf", { day: countdown.day, total: countdown.total })}</>;
    case "lastDay":
      return <>{t("lastDay")}</>;
    case "ended":
      return null;
  }
}

/**
 * Heights are minimums, not aspect ratios: the hero clips its photo
 * (overflow-hidden), which would also clip text if a fixed ratio were too short.
 *
 * The dashboard's featured trip: the Active trip, otherwise the next Upcoming one.
 * The cover (or the type's gradient) fills a rounded hero; text sits in a block
 * whose own ink scrim is at least 72 % wherever there is text, so white text keeps
 * >= 4.5:1 even over a white photo. The countdown is the screen's one coral
 * highlight, on a solid white chip (coral on white is 5.4:1). The whole hero is a
 * single link to the trip.
 */
export function NextTripHero({
  trip,
  status,
  countdown,
  coverUrl,
  thumbUrl,
}: {
  trip: Trip;
  status: TripStatus;
  countdown: TripCountdown;
  coverUrl: string | undefined;
  thumbUrl: string | undefined;
}) {
  const t = useTranslations("home.nextTrip");

  return (
    <section aria-labelledby="next-trip-title" data-testid="next-trip-hero">
      <Link
        href={`/trips/${trip.id}`}
        className="group relative isolate flex min-h-72 flex-col justify-between overflow-hidden rounded-3xl bg-primary-strong shadow-soft focus-ring sm:min-h-80 xl:min-h-96"
      >
        <TripCover
          tripType={trip.tripType}
          thumbUrl={thumbUrl}
          coverUrl={coverUrl}
          sizes="(min-width: 1152px) 72rem, 100vw"
          eager
          className="absolute inset-0 -z-10 transition-transform duration-500 group-hover:scale-[1.02]"
        />

        <div className="flex items-start justify-between gap-3 p-4 sm:p-6">
          {countdown.kind !== "ended" ? (
            <span
              data-testid="trip-countdown"
              className="inline-flex min-h-9 items-center gap-2 rounded-full bg-card px-3.5 text-sm font-semibold text-accent-coral tabular-nums shadow-raised"
            >
              <CalendarClock aria-hidden className="size-4" />
              <CountdownLabel countdown={countdown} />
            </span>
          ) : null}
        </div>

        {/* Text block with its own scrim: ≥ 72 % ink under every line of text, then
            a fade above it (where there is no text) into the photo. */}
        <div className="flex flex-col gap-2 scrim-text px-4 pt-14 pb-4 text-white sm:px-6 sm:pb-6 lg:px-8 lg:pb-8">
          <div className="flex flex-wrap items-center gap-2">
            <TripStatusBadge status={status} />
            <span className="text-sm font-medium">
              {t(status === "active" ? "active" : "upcoming")}
            </span>
          </div>
          <h2
            id="next-trip-title"
            dir="auto"
            className="line-clamp-2 text-start text-display font-bold wrap-anywhere lg:text-display-lg"
          >
            {trip.name}
          </h2>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm sm:text-base">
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
                <TripDateRange
                  startDate={trip.startDate}
                  endDate={trip.endDate}
                />
              </span>
            </p>
            <span className="hidden items-center gap-2 rounded-lg bg-card px-4 py-2.5 text-sm font-semibold text-primary-strong shadow-raised sm:inline-flex">
              {t("open")}
              <ArrowRight aria-hidden className="size-4 rtl:-scale-x-100" />
            </span>
          </div>
        </div>
      </Link>
    </section>
  );
}
