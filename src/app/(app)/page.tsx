import { ChevronRight, Plus, Tent } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { richTags } from "@/components/i18n/rich-text";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { pickNextTrip, tripCountdown } from "@/domain/trip-countdown";
import {
  groupTripsByStatus,
  TRIP_STATUS_ORDER,
  tripStatus,
} from "@/domain/trip-status";
import { NextTripHero } from "@/features/trips/components/next-trip-hero";
import { PastTripsList } from "@/features/trips/components/past-trips-list";
import { TripCard } from "@/features/trips/components/trip-card";
import { getCoverUrls, getMyTrips } from "@/features/trips/queries";
import { requireOnboardedProfile } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

/** "Now" for this request; statuses are derived per trip in its own time zone. */
const requestTime = () => new Date();

/** Past trips shown before "Show all" (owner decision 3). */
const PAST_TRIPS_SHOWN = 6;

/**
 * Columns follow the width actually available (container queries), not the
 * viewport: the side rail takes 16rem from md, so 768–1024 px screens get one or two
 * comfortable columns instead of three cramped ones.
 */
const GRID = "grid gap-4 @xl:grid-cols-2 @4xl:grid-cols-3 @4xl:gap-6";

export default async function HomePage() {
  const t = await getTranslations("home");
  const tStatus = await getTranslations("trips.status");
  const [profile, trips] = await Promise.all([
    requireOnboardedProfile("/"),
    getMyTrips(),
  ]);
  const now = requestTime();
  const groups = groupTripsByStatus(trips, now);
  // Both stored sizes: cards and the hero let the browser pick (srcset).
  const [thumbs, covers] = await Promise.all([
    getCoverUrls(trips, "thumb"),
    getCoverUrls(trips, "cover"),
  ]);
  // The featured trip also stays in its regular group below (owner decision).
  const next = pickNextTrip(trips, now);

  const card = (
    trip: (typeof trips)[number],
    status = tripStatus(trip, now),
  ) => (
    <TripCard
      key={trip.id}
      trip={trip}
      status={status}
      thumbUrl={thumbs[trip.id]}
      coverUrl={covers[trip.id]}
    />
  );

  return (
    <section
      aria-labelledby="home-title"
      className="@container flex flex-col gap-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          {/* A quiet, localized greeting (owner decision 4); the title leads. */}
          <p className="text-sm text-muted-foreground" data-testid="greeting">
            {t.rich("greeting", { name: profile.displayName, ...richTags })}
          </p>
          <h1 id="home-title" className="text-h1 font-bold md:text-h1-lg">
            {t("title")}
          </h1>
        </div>
        {trips.length > 0 ? (
          <Link
            href="/trips/new"
            className={cn(buttonVariants(), "w-full sm:w-auto")}
          >
            <Plus aria-hidden />
            {t("newTrip")}
          </Link>
        ) : null}
      </div>

      {trips.length === 0 ? (
        <EmptyState
          icon={Tent}
          title={t("emptyTitle")}
          action={
            <Link href="/trips/new" className={buttonVariants()}>
              {t("emptyAction")}
              {/* Directional icons mirror in RTL; maps, photos and coordinates never do. */}
              <ChevronRight
                aria-hidden
                data-testid="directional-icon"
                className="size-4 rtl:-scale-x-100"
              />
            </Link>
          }
        >
          {t("emptyBody")}
        </EmptyState>
      ) : (
        <>
          {next ? (
            <NextTripHero
              trip={next}
              status={tripStatus(next, now)}
              countdown={tripCountdown(next, now)}
              thumbUrl={thumbs[next.id]}
              coverUrl={covers[next.id]}
            />
          ) : null}

          {TRIP_STATUS_ORDER.filter((status) => groups[status].length > 0).map(
            (status) => {
              const list = groups[status];
              return (
                <section
                  key={status}
                  aria-labelledby={`trips-${status}`}
                  data-testid={`trips-${status}`}
                  className="flex flex-col gap-4"
                >
                  <h2
                    id={`trips-${status}`}
                    className="flex items-center gap-2 text-h2 font-semibold"
                  >
                    {tStatus(status)}
                    <span
                      aria-hidden
                      className="rounded-full bg-muted px-2 py-0.5 text-caption font-semibold text-muted-foreground tabular-nums"
                    >
                      {list.length}
                    </span>
                    <span className="sr-only">({list.length})</span>
                  </h2>
                  {status === "past" ? (
                    <PastTripsList
                      className={GRID}
                      total={list.length}
                      visible={list
                        .slice(0, PAST_TRIPS_SHOWN)
                        .map((trip) => card(trip, status))}
                      more={
                        list.length > PAST_TRIPS_SHOWN
                          ? list
                              .slice(PAST_TRIPS_SHOWN)
                              .map((trip) => card(trip, status))
                          : null
                      }
                    />
                  ) : (
                    <ul className={GRID}>
                      {list.map((trip) => card(trip, status))}
                    </ul>
                  )}
                </section>
              );
            },
          )}
        </>
      )}
    </section>
  );
}
