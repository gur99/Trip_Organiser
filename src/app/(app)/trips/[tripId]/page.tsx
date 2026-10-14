import { Sparkles } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { TripDetailsList } from "@/features/trips/components/trip-details-list";
import { getTripForMember } from "@/features/trips/queries";

export default async function TripOverviewPage({
  params,
}: PageProps<"/trips/[tripId]">) {
  const trip = await getTripForMember((await params).tripId);
  if (!trip) notFound();
  const t = await getTranslations("trip.overview");

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-labelledby="trip-details"
        className="flex flex-col gap-4 rounded-2xl border p-4"
      >
        <h2 id="trip-details" className="font-medium">
          {t("detailsTitle")}
        </h2>
        <TripDetailsList trip={trip} />
      </section>
      <section
        aria-labelledby="trip-coming-soon"
        className="flex items-start gap-3 rounded-2xl border border-dashed p-4"
      >
        <Sparkles aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
        <div className="flex flex-col gap-1">
          <h2 id="trip-coming-soon" className="font-medium">
            {t("comingSoonTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("comingSoonBody")}</p>
        </div>
      </section>
    </div>
  );
}
