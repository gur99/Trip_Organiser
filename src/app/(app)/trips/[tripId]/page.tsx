import { CalendarDays, ClipboardList, Sparkles, Users } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { SectionCard } from "@/components/ui/card";
import { StatTile } from "@/components/ui/stat-tile";
import { tripLengthDays } from "@/domain/calendar-date";
import { TYPE_ICONS } from "@/features/trips/components/trip-cover";
import { TripTypeLabel } from "@/features/trips/components/trip-display";
import { TripDetailsList } from "@/features/trips/components/trip-details-list";
import { getTripForMember } from "@/features/trips/queries";

/**
 * Overview: stat tiles under the hero (on phones the type tile takes its own row,
 * so long custom labels wrap instead of being cut), then the trip's details. On `lg` the
 * details sit in a 20rem summary column next to the main column; on phones they
 * come first (they are first in the DOM, and the grid moves them on `lg`).
 */
export default async function TripOverviewPage({
  params,
}: PageProps<"/trips/[tripId]">) {
  const trip = await getTripForMember((await params).tripId);
  if (!trip) notFound();
  const t = await getTranslations("trip");
  const days = tripLengthDays(trip.startDate, trip.endDate);

  return (
    <div className="flex flex-col gap-6">
      <section aria-label={t("stats.label")} data-testid="trip-stats">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4">
          <li className="min-w-0">
            <StatTile
              icon={CalendarDays}
              value={days}
              label={t("stats.days", { count: days })}
            />
          </li>
          <li className="min-w-0">
            <StatTile
              icon={Users}
              value={trip.participantCount}
              label={t("stats.participants", {
                count: trip.participantCount,
              })}
            />
          </li>
          <li className="col-span-2 min-w-0 sm:col-span-1">
            <StatTile
              icon={TYPE_ICONS[trip.tripType ?? "none"]}
              value={
                trip.tripType ? (
                  // Custom labels can be long (40 characters): wrap, never cut.
                  <span className="block text-base leading-snug font-semibold break-words">
                    <TripTypeLabel
                      tripType={trip.tripType}
                      customTypeLabel={trip.customTypeLabel}
                    />
                  </span>
                ) : (
                  "—"
                )
              }
              label={trip.tripType ? t("stats.type") : t("stats.noType")}
            />
          </li>
        </ul>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <SectionCard
          id="trip-details"
          title={t("overview.detailsTitle")}
          icon={ClipboardList}
          className="min-w-0 lg:col-start-2 lg:row-start-1"
        >
          <TripDetailsList trip={trip} />
        </SectionCard>
        <SectionCard
          id="trip-coming-soon"
          title={t("overview.comingSoonTitle")}
          icon={Sparkles}
          tone="coral"
          className="min-w-0 lg:col-start-1 lg:row-start-1"
        >
          <p className="text-muted-foreground">
            {t("overview.comingSoonBody")}
          </p>
        </SectionCard>
      </div>
    </div>
  );
}
