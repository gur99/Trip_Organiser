import { useFormatter, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { isoDateToUtc, tripLengthDays } from "@/domain/calendar-date";
import type { TripStatus } from "@/domain/trip-status";
import { cn } from "@/lib/utils";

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

const STATUS_STYLES: Record<TripStatus, string> = {
  active: "bg-primary text-primary-foreground",
  upcoming: "border-primary/40 bg-primary/5 text-foreground",
  past: "bg-muted text-muted-foreground",
};

export function TripStatusBadge({ status }: { status: TripStatus }) {
  const t = useTranslations("trips.status");
  return (
    <Badge
      variant="outline"
      data-status={status}
      className={cn("h-6 px-2.5", STATUS_STYLES[status])}
    >
      {t(status)}
    </Badge>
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
