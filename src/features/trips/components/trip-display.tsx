import { useFormatter, useTranslations } from "next-intl";

import { type PillTone, StatusPill } from "@/components/ui/status-pill";
import { isoDateToUtc, tripLengthDays } from "@/domain/calendar-date";
import type { TripStatus } from "@/domain/trip-status";

import type { TripType } from "../schemas";

/**
 * Trip dates in the user's locale. They are calendar days: formatted in UTC from
 * midnight UTC, so no time zone (the viewer's or the trip's) can shift them.
 */
export function TripDateRange({
  startDate,
  endDate,
  className,
}: {
  startDate: string;
  endDate: string;
  className?: string;
}) {
  const format = useFormatter();
  const start = isoDateToUtc(startDate);
  const end = isoDateToUtc(endDate);
  if (!start || !end) return null;
  const options = { dateStyle: "medium", timeZone: "UTC" } as const;
  return (
    <span className={className}>
      {startDate === endDate
        ? format.dateTime(start, options)
        : format.dateTimeRange(start, end, options)}
    </span>
  );
}

export function TripLength({
  startDate,
  endDate,
}: {
  startDate: string;
  endDate: string;
}) {
  const t = useTranslations("trips");
  return <>{t("length", { days: tripLengthDays(startDate, endDate) })}</>;
}

const STATUS_TONES: Record<TripStatus, PillTone> = {
  active: "solid",
  upcoming: "primary",
  past: "neutral",
};

export function TripStatusBadge({
  status,
  className,
}: {
  status: TripStatus;
  className?: string;
}) {
  const t = useTranslations("trips.status");
  return (
    <StatusPill
      tone={STATUS_TONES[status]}
      data-status={status}
      className={className}
    >
      {t(status)}
    </StatusPill>
  );
}

/** The trip type; a custom label is user content and is never translated. */
export function TripTypeLabel({
  tripType,
  customTypeLabel,
}: {
  tripType: TripType;
  customTypeLabel: string | null;
}) {
  const t = useTranslations("trips.types");
  if (tripType === "custom" && customTypeLabel) {
    return <bdi dir="auto">{customTypeLabel}</bdi>;
  }
  return <>{t(tripType)}</>;
}
