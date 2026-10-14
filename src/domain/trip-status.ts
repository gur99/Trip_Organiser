/**
 * Trip status (Active / Upcoming / Past) is derived from the trip's dates and
 * "today" in the trip's own time zone, so everyone sees the same status whatever
 * their device's zone. Pure functions; the clock is always passed in.
 */
import type { IsoDate } from "./calendar-date";

export type TripStatus = "active" | "upcoming" | "past";

export const TRIP_STATUS_ORDER: readonly TripStatus[] = [
  "active",
  "upcoming",
  "past",
];

export interface TripDates {
  startDate: IsoDate;
  endDate: IsoDate;
  timezone: string;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      calendar: "gregory",
      numberingSystem: "latn",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/**
 * The calendar date at instant `now` in `timeZone`. Computed from the wall-clock
 * date in that zone (not by adding offsets), so DST changes, half-hour zones and
 * the date line are all handled by the platform's time zone data. An unknown zone
 * falls back to UTC.
 */
export function todayInTimeZone(timeZone: string, now: Date): IsoDate {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = formatterFor(timeZone);
  } catch {
    formatter = formatterFor("UTC");
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(now).map((part) => [part.type, part.value]),
  );
  return `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}`;
}

export function tripStatus(trip: TripDates, now: Date): TripStatus {
  const today = todayInTimeZone(trip.timezone, now);
  // Four-digit ISO dates compare correctly as strings.
  if (today < trip.startDate) return "upcoming";
  if (today > trip.endDate) return "past";
  return "active";
}

/**
 * Groups trips for the dashboard: Active (ending soonest first), Upcoming
 * (starting soonest first) and Past (most recent first).
 */
export function groupTripsByStatus<T extends TripDates>(
  trips: readonly T[],
  now: Date,
): Record<TripStatus, T[]> {
  const groups: Record<TripStatus, T[]> = {
    active: [],
    upcoming: [],
    past: [],
  };
  for (const trip of trips) groups[tripStatus(trip, now)].push(trip);

  const byEnd = (a: T, b: T) => a.endDate.localeCompare(b.endDate);
  const byStart = (a: T, b: T) => a.startDate.localeCompare(b.startDate);
  groups.active.sort((a, b) => byEnd(a, b) || byStart(a, b));
  groups.upcoming.sort((a, b) => byStart(a, b) || byEnd(a, b));
  groups.past.sort((a, b) => byEnd(b, a) || byStart(b, a));
  return groups;
}
