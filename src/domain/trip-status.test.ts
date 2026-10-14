import { describe, expect, it } from "vitest";

import {
  groupTripsByStatus,
  todayInTimeZone,
  type TripDates,
  tripStatus,
} from "./trip-status";

const at = (iso: string) => new Date(iso);

describe("todayInTimeZone", () => {
  it.each([
    // [zone, instant, local calendar date]
    ["UTC", "2026-11-01T23:59:59Z", "2026-11-01"],
    ["UTC", "2026-11-02T00:00:00Z", "2026-11-02"],
    // Furthest ahead (+14) and behind (−11) of UTC: the same instant is two dates apart.
    ["Pacific/Kiritimati", "2026-11-01T10:00:00Z", "2026-11-02"],
    ["Pacific/Pago_Pago", "2026-11-01T10:00:00Z", "2026-10-31"],
    // A +05:45 zone around local midnight.
    ["Asia/Kathmandu", "2026-11-01T18:14:59Z", "2026-11-01"],
    ["Asia/Kathmandu", "2026-11-01T18:15:00Z", "2026-11-02"],
    // New York: DST starts 2026-03-08 and ends 2026-11-01.
    ["America/New_York", "2026-03-08T04:59:59Z", "2026-03-07"],
    ["America/New_York", "2026-03-08T05:00:00Z", "2026-03-08"],
    ["America/New_York", "2026-03-09T03:59:59Z", "2026-03-08"],
    ["America/New_York", "2026-03-09T04:00:00Z", "2026-03-09"],
    ["America/New_York", "2026-11-01T03:59:59Z", "2026-10-31"],
    ["America/New_York", "2026-11-01T04:00:00Z", "2026-11-01"],
    ["America/New_York", "2026-11-02T04:59:59Z", "2026-11-01"],
    ["America/New_York", "2026-11-02T05:00:00Z", "2026-11-02"],
    // Jerusalem: DST ends on Sunday 2026-10-25 (+03 → +02).
    ["Asia/Jerusalem", "2026-10-24T20:59:59Z", "2026-10-24"],
    ["Asia/Jerusalem", "2026-10-24T21:00:00Z", "2026-10-25"],
    ["Asia/Jerusalem", "2026-10-25T21:59:59Z", "2026-10-25"],
    ["Asia/Jerusalem", "2026-10-25T22:00:00Z", "2026-10-26"],
    // Lord Howe Island has a 30-minute DST shift (+10:30 → +11 in October).
    ["Australia/Lord_Howe", "2026-11-01T12:59:59Z", "2026-11-01"],
    ["Australia/Lord_Howe", "2026-11-01T13:00:00Z", "2026-11-02"],
  ])("%s at %s is %s", (zone, instant, expected) => {
    expect(todayInTimeZone(zone, at(instant))).toBe(expected);
  });

  it("falls back to UTC for an unknown zone", () => {
    expect(
      todayInTimeZone("Mars/Olympus_Mons", at("2026-11-01T23:30:00Z")),
    ).toBe("2026-11-01");
  });
});

describe("tripStatus", () => {
  const negev: TripDates = {
    startDate: "2026-11-01",
    endDate: "2026-11-03",
    timezone: "Asia/Jerusalem", // +02 in November
  };

  it("is upcoming until the first day starts in the trip's time zone", () => {
    expect(tripStatus(negev, at("2026-10-31T21:59:59Z"))).toBe("upcoming");
    expect(tripStatus(negev, at("2026-10-31T22:00:00Z"))).toBe("active");
  });

  it("is active through the whole last day, then past", () => {
    expect(tripStatus(negev, at("2026-11-03T21:59:59Z"))).toBe("active");
    expect(tripStatus(negev, at("2026-11-03T22:00:00Z"))).toBe("past");
  });

  it("handles single-day trips", () => {
    const day = { ...negev, endDate: "2026-11-01" };
    expect(tripStatus(day, at("2026-10-31T21:59:59Z"))).toBe("upcoming");
    expect(tripStatus(day, at("2026-11-01T12:00:00Z"))).toBe("active");
    expect(tripStatus(day, at("2026-11-01T22:00:00Z"))).toBe("past");
  });

  it("depends on the trip's zone, not the viewer's", () => {
    const instant = at("2026-11-01T10:00:00Z");
    const dates = { startDate: "2026-11-02", endDate: "2026-11-02" };
    expect(
      tripStatus({ ...dates, timezone: "Pacific/Kiritimati" }, instant),
    ).toBe("active");
    expect(
      tripStatus({ ...dates, timezone: "Pacific/Pago_Pago" }, instant),
    ).toBe("upcoming");
  });

  it("works for dates far in the past or future", () => {
    const now = at("2026-11-01T12:00:00Z");
    const tz = "UTC";
    expect(
      tripStatus(
        { startDate: "0001-01-01", endDate: "0001-01-02", timezone: tz },
        now,
      ),
    ).toBe("past");
    expect(
      tripStatus(
        { startDate: "9999-12-30", endDate: "9999-12-31", timezone: tz },
        now,
      ),
    ).toBe("upcoming");
    expect(
      tripStatus(
        { startDate: "0001-01-01", endDate: "9999-12-31", timezone: tz },
        now,
      ),
    ).toBe("active");
  });
});

describe("groupTripsByStatus", () => {
  const trip = (id: string, startDate: string, endDate: string) => ({
    id,
    startDate,
    endDate,
    timezone: "UTC",
  });
  const now = at("2026-06-15T12:00:00Z");

  it("groups and orders trips for the dashboard", () => {
    const groups = groupTripsByStatus(
      [
        trip("past-old", "2025-01-01", "2025-01-05"),
        trip("upcoming-late", "2026-09-01", "2026-09-02"),
        trip("active-long", "2026-06-01", "2026-12-31"),
        trip("past-recent", "2026-06-01", "2026-06-10"),
        trip("upcoming-soon", "2026-06-16", "2026-06-20"),
        trip("active-ending", "2026-06-10", "2026-06-15"),
      ],
      now,
    );
    const ids = (list: { id: string }[]) => list.map((t) => t.id);
    expect(ids(groups.active)).toEqual(["active-ending", "active-long"]);
    expect(ids(groups.upcoming)).toEqual(["upcoming-soon", "upcoming-late"]);
    expect(ids(groups.past)).toEqual(["past-recent", "past-old"]);
  });

  it("returns empty groups when there are no trips", () => {
    expect(groupTripsByStatus([], now)).toEqual({
      active: [],
      upcoming: [],
      past: [],
    });
  });
});
