import { useTranslations } from "next-intl";

import type { Trip } from "../queries";
import { TripDateRange, TripLength, TripTypeLabel } from "./trip-display";

/** Read-only trip details (Overview, and Settings for Editors). */
export function TripDetailsList({ trip }: { trip: Trip }) {
  const t = useTranslations("trip.overview");
  const tTrips = useTranslations("trips");

  const rows: { label: string; value: React.ReactNode; ltr?: boolean }[] = [
    {
      label: t("dates"),
      value: (
        <TripDateRange startDate={trip.startDate} endDate={trip.endDate} />
      ),
    },
    {
      label: t("length"),
      value: <TripLength startDate={trip.startDate} endDate={trip.endDate} />,
    },
    {
      label: t("timezone"),
      value: trip.timezone.replaceAll("_", " "),
      ltr: true,
    },
    {
      label: t("participants"),
      value: tTrips("card.participants", { count: trip.participantCount }),
    },
  ];
  if (trip.destination) {
    rows.unshift({
      label: t("destination"),
      value: <bdi dir="auto">{trip.destination}</bdi>,
    });
  }
  if (trip.tripType) {
    rows.push({
      label: t("type"),
      value: (
        <TripTypeLabel
          tripType={trip.tripType}
          customTypeLabel={trip.customTypeLabel}
        />
      ),
    });
  }

  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[max-content_1fr]">
      {rows.map(({ label, value, ltr }) => (
        <div key={label} className="contents">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd dir={ltr ? "ltr" : undefined} className="text-start">
            {value}
          </dd>
        </div>
      ))}
      {trip.description ? (
        <div className="contents">
          <dt className="text-sm text-muted-foreground">{t("description")}</dt>
          <dd dir="auto" className="whitespace-pre-line">
            {trip.description}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}
