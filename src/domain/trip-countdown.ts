/**
 * Presentation helpers for the dashboard's next-trip banner. Like tripStatus, they
 * use "today" in the trip's own time zone, so everyone sees the same countdown
 * whatever their device's zone. Pure functions; the clock is always passed in.
 */
import { daysBetween, tripLengthDays } from "./calendar-date";
import {
  groupTripsByStatus,
  todayInTimeZone,
  type TripDates,
} from "./trip-status";

export type TripCountdown =
  /** Upcoming: whole calendar days until the first day (1 = tomorrow). */
  | { kind: "startsIn"; days: number }
  /** A one-day trip, today. */
  | { kind: "today" }
  /** Day `day` of `total` (1-based), before the last day. */
  | { kind: "dayOf"; day: number; total: number }
  /** The last day of a trip longer than one day. */
  | { kind: "lastDay"; total: number }
  | { kind: "ended" };

export function tripCountdown(trip: TripDates, now: Date): TripCountdown {
  const today = todayInTimeZone(trip.timezone, now);
  // Four-digit ISO dates compare correctly as strings.
  if (today < trip.startDate) {
    return { kind: "startsIn", days: daysBetween(today, trip.startDate) };
  }
  if (today > trip.endDate) return { kind: "ended" };

  const total = tripLengthDays(trip.startDate, trip.endDate);
  if (total === 1) return { kind: "today" };
  const day = daysBetween(trip.startDate, today) + 1;
  return day === total
    ? { kind: "lastDay", total }
    : { kind: "dayOf", day, total };
}

/**
 * The trip to feature on the dashboard: the Active trip that ends soonest,
 * otherwise the Upcoming trip that starts soonest, otherwise none (only Past trips
 * or no trips at all).
 */
export function pickNextTrip<T extends TripDates>(
  trips: readonly T[],
  now: Date,
): T | null {
  const groups = groupTripsByStatus(trips, now);
  return groups.active[0] ?? groups.upcoming[0] ?? null;
}
