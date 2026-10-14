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
    <dl className="flex flex-col divide-y">
      {rows.map(({ label, value, ltr }) => (
        <div
          key={label}
          className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0"
        >
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd
            dir={ltr ? "ltr" : undefined}
            className="text-start font-medium wrap-anywhere"
          >
            {value}
          </dd>
        </div>
      ))}
      {trip.description ? (
        <div className="flex flex-col gap-0.5 py-2.5 last:pb-0">
          <dt className="text-sm text-muted-foreground">{t("description")}</dt>
          <dd
            dir="auto"
            className="text-start wrap-anywhere whitespace-pre-line"
          >
            {trip.description}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}
