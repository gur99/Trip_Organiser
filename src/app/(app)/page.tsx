import { ChevronRight, Plus, Tent } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { groupTripsByStatus, TRIP_STATUS_ORDER } from "@/domain/trip-status";
import { TripCard } from "@/features/trips/components/trip-card";
import { getCoverUrls, getMyTrips } from "@/features/trips/queries";
import { cn } from "@/lib/utils";

/** "Now" for this request; statuses are derived per trip in its own time zone. */
const requestTime = () => new Date();

export default async function HomePage() {
  const t = await getTranslations("home");
  const tStatus = await getTranslations("trips.status");
  const trips = await getMyTrips();
  const groups = groupTripsByStatus(trips, requestTime());
  const thumbs = await getCoverUrls(trips, "thumb");

  return (
    <section aria-labelledby="home-title" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="home-title" className="text-2xl font-semibold">
          {t("title")}
        </h1>
        {trips.length > 0 ? (
          <Link href="/trips/new" className={cn(buttonVariants(), "h-11 px-4")}>
            <Plus aria-hidden />
            {t("newTrip")}
          </Link>
        ) : null}
      </div>

      {trips.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center">
          <Tent aria-hidden className="size-10 text-primary" />
          <h2 className="text-lg font-medium">{t("emptyTitle")}</h2>
          <p className="max-w-sm text-muted-foreground">{t("emptyBody")}</p>
          <Link
            href="/trips/new"
            className={cn(buttonVariants(), "mt-2 h-11 px-4")}
          >
            {t("emptyAction")}
            {/* Directional icons mirror in RTL; maps, photos and coordinates never do. */}
            <ChevronRight
              aria-hidden
              data-testid="directional-icon"
              className="size-4 rtl:-scale-x-100"
            />
          </Link>
        </div>
      ) : (
        TRIP_STATUS_ORDER.filter((status) => groups[status].length > 0).map(
          (status) => (
            <section
              key={status}
              aria-labelledby={`trips-${status}`}
              data-testid={`trips-${status}`}
              className="flex flex-col gap-3"
            >
              <h2
                id={`trips-${status}`}
                className="flex items-center gap-2 text-lg font-medium"
              >
                {tStatus(status)}
                <span className="text-sm font-normal text-muted-foreground">
                  ({groups[status].length})
                </span>
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {groups[status].map((trip) => (
                  <TripCard
                    key={trip.id}
                    trip={trip}
                    status={status}
                    thumbUrl={thumbs[trip.id]}
                  />
                ))}
              </ul>
            </section>
          ),
        )
      )}
    </section>
  );
}
