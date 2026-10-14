import { describe, expect, it } from "vitest";

import { pickNextTrip, tripCountdown } from "./trip-countdown";
import type { TripDates } from "./trip-status";

const at = (iso: string) => new Date(iso);
const trip = (
  startDate: string,
  endDate: string,
  timezone = "UTC",
): TripDates => ({ startDate, endDate, timezone });

describe("tripCountdown", () => {
  const week = trip("2026-11-10", "2026-11-16");

  it.each([
    ["2026-10-29T12:00:00Z", { kind: "startsIn", days: 12 }],
    ["2026-11-08T23:59:59Z", { kind: "startsIn", days: 2 }],
    ["2026-11-09T00:00:00Z", { kind: "startsIn", days: 1 }],
    ["2026-11-09T23:59:59Z", { kind: "startsIn", days: 1 }],
    ["2026-11-10T00:00:00Z", { kind: "dayOf", day: 1, total: 7 }],
    ["2026-11-12T08:00:00Z", { kind: "dayOf", day: 3, total: 7 }],
    ["2026-11-15T23:59:59Z", { kind: "dayOf", day: 6, total: 7 }],
    ["2026-11-16T00:00:00Z", { kind: "lastDay", total: 7 }],
    ["2026-11-17T00:00:00Z", { kind: "ended" }],
  ])("a week-long trip at %s", (now, expected) => {
    expect(tripCountdown(week, at(now))).toEqual(expected);
  });

  it("a one-day trip is 'today' on its day, never 'day 1 of 1'", () => {
    const day = trip("2026-11-10", "2026-11-10");
    expect(tripCountdown(day, at("2026-11-09T12:00:00Z"))).toEqual({
      kind: "startsIn",
      days: 1,
    });
    expect(tripCountdown(day, at("2026-11-10T12:00:00Z"))).toEqual({
      kind: "today",
    });
    expect(tripCountdown(day, at("2026-11-11T00:00:00Z"))).toEqual({
      kind: "ended",
    });
  });

  it("a two-day trip goes straight from day 1 to the last day", () => {
    const two = trip("2026-11-10", "2026-11-11");
    expect(tripCountdown(two, at("2026-11-10T12:00:00Z"))).toEqual({
      kind: "dayOf",
      day: 1,
      total: 2,
    });
    expect(tripCountdown(two, at("2026-11-11T12:00:00Z"))).toEqual({
      kind: "lastDay",
      total: 2,
    });
  });

  it("counts in the trip's own time zone, not the viewer's", () => {
    // 2026-11-09 20:00 UTC is already 2026-11-10 in Tokyo (+09:00).
    const now = at("2026-11-09T20:00:00Z");
    expect(
      tripCountdown(trip("2026-11-10", "2026-11-12", "Asia/Tokyo"), now),
    ).toEqual({ kind: "dayOf", day: 1, total: 3 });
    expect(
      tripCountdown(
        trip("2026-11-10", "2026-11-12", "America/Los_Angeles"),
        now,
      ),
    ).toEqual({ kind: "startsIn", days: 1 });
  });

  it("calendar days are not shortened or lengthened by a DST change", () => {
    // New York leaves DST on 2026-11-01 (that day has 25 hours).
    const ny = trip("2026-11-03", "2026-11-05", "America/New_York");
    expect(tripCountdown(ny, at("2026-10-31T16:00:00Z"))).toEqual({
      kind: "startsIn",
      days: 3,
    });
    expect(tripCountdown(ny, at("2026-11-02T04:59:59Z"))).toEqual({
      kind: "startsIn",
      days: 2,
    });
    expect(tripCountdown(ny, at("2026-11-02T05:00:00Z"))).toEqual({
      kind: "startsIn",
      days: 1,
    });
  });

  it("handles long distances to the start", () => {
    expect(
      tripCountdown(
        trip("2027-10-29", "2027-11-02"),
        at("2026-10-29T00:00:00Z"),
      ),
    ).toEqual({ kind: "startsIn", days: 365 });
  });
});

describe("pickNextTrip", () => {
  const now = at("2026-11-10T12:00:00Z");
  const past = { id: "past", ...trip("2026-10-01", "2026-10-05") };
  const soon = { id: "soon", ...trip("2026-11-20", "2026-11-22") };
  const later = { id: "later", ...trip("2026-12-01", "2026-12-03") };
  const activeLong = { id: "active-long", ...trip("2026-11-01", "2026-11-30") };
  const activeShort = {
    id: "active-short",
    ...trip("2026-11-09", "2026-11-12"),
  };

  it("prefers an Active trip, the one ending soonest", () => {
    expect(
      pickNextTrip([later, activeLong, soon, activeShort, past], now)?.id,
    ).toBe("active-short");
  });

  it("otherwise picks the Upcoming trip that starts soonest", () => {
    expect(pickNextTrip([later, past, soon], now)?.id).toBe("soon");
  });

  it("returns null with only Past trips or none", () => {
    expect(pickNextTrip([past], now)).toBeNull();
    expect(pickNextTrip([], now)).toBeNull();
  });

  it("uses each trip's own time zone to decide what is Active", () => {
    // Starts "today" in Tokyo but "tomorrow" in UTC.
    const tokyo = {
      id: "tokyo",
      ...trip("2026-11-11", "2026-11-13", "Asia/Tokyo"),
    };
    const utc = { id: "utc", ...trip("2026-11-11", "2026-11-11") };
    const lateEvening = at("2026-11-10T20:00:00Z");
    expect(pickNextTrip([utc, tokyo], lateEvening)?.id).toBe("tokyo");
  });
});
