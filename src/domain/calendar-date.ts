/**
 * Calendar dates ("YYYY-MM-DD") as stored in Postgres `date` columns. They are
 * days, not instants: never shift them through a time zone. Pure functions.
 */

/** ISO 8601 calendar date with a four-digit year, e.g. "2026-11-03". */
export type IsoDate = string;

/** The range the database accepts (trips_dates_iso_range); trips may be any length. */
export const MIN_ISO_DATE: IsoDate = "0001-01-01";
export const MAX_ISO_DATE: IsoDate = "9999-12-31";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** A UTC midnight Date for the calendar date, or null if it isn't a real date. */
export function isoDateToUtc(value: string): Date | null {
  const match = ISO_DATE.exec(value);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  if (year < 1) return null;
  const date = new Date(0);
  // setUTCFullYear, not Date.UTC: Date.UTC maps years 0–99 to 1900–1999.
  date.setUTCFullYear(year, month - 1, day);
  const roundTrips =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return roundTrips ? date : null;
}

export function isIsoDate(value: string): value is IsoDate {
  return isoDateToUtc(value) !== null;
}

/** Whole days from `start` to `end` (0 when equal, negative when end is earlier). */
export function daysBetween(start: IsoDate, end: IsoDate): number {
  const from = isoDateToUtc(start);
  const to = isoDateToUtc(end);
  if (!from || !to) throw new RangeError("Invalid calendar date");
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

/** Number of calendar days a trip covers, counting both ends (a one-day trip is 1). */
export function tripLengthDays(start: IsoDate, end: IsoDate): number {
  return daysBetween(start, end) + 1;
}

/** Above this length the form shows a soft, non-blocking warning (D14). */
export const LONG_TRIP_DAYS = 365;

export function isLongTrip(start: IsoDate, end: IsoDate): boolean {
  return tripLengthDays(start, end) > LONG_TRIP_DAYS;
}
