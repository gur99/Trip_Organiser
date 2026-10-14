import { describe, expect, it } from "vitest";

import {
  daysBetween,
  isIsoDate,
  isLongTrip,
  isoDateToUtc,
  MAX_ISO_DATE,
  MIN_ISO_DATE,
  tripLengthDays,
} from "./calendar-date";

describe("isIsoDate", () => {
  it.each([
    "2026-11-03",
    "2024-02-29",
    "2000-01-01",
    "1850-06-01",
    "2350-12-31",
    MIN_ISO_DATE,
    MAX_ISO_DATE,
  ])("accepts %s", (value) => {
    expect(isIsoDate(value)).toBe(true);
  });

  it.each([
    "",
    "2026-02-29",
    "2026-13-01",
    "2026-00-10",
    "2026-04-31",
    "2026-1-01",
    "26-01-01",
    "10000-01-01",
    "0000-01-01",
    "2026-01-01T00:00:00Z",
    " 2026-01-01",
  ])("rejects %j", (value) => {
    expect(isIsoDate(value)).toBe(false);
  });
});

describe("isoDateToUtc", () => {
  it("keeps years below 100 instead of mapping them to the 1900s", () => {
    expect(isoDateToUtc("0001-01-01")?.getUTCFullYear()).toBe(1);
    expect(isoDateToUtc("0099-12-31")?.getUTCFullYear()).toBe(99);
  });

  it("is midnight UTC, so formatting in UTC never shifts the day", () => {
    expect(isoDateToUtc("2026-11-03")?.toISOString()).toBe(
      "2026-11-03T00:00:00.000Z",
    );
  });
});

describe("trip length", () => {
  it("counts both ends", () => {
    expect(tripLengthDays("2026-05-05", "2026-05-05")).toBe(1);
    expect(tripLengthDays("2026-05-05", "2026-05-07")).toBe(3);
  });

  it("is unaffected by DST changes (calendar days, not hours)", () => {
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
  });

  it("handles leap years and very long spans", () => {
    expect(tripLengthDays("2024-01-01", "2024-12-31")).toBe(366);
    expect(tripLengthDays(MIN_ISO_DATE, MAX_ISO_DATE)).toBe(3_652_059);
  });

  it("warns only above 365 days", () => {
    expect(isLongTrip("2026-01-01", "2026-12-31")).toBe(false); // 365 days
    expect(isLongTrip("2026-01-01", "2027-01-01")).toBe(true); // 366 days
  });

  it("rejects invalid dates", () => {
    expect(() => daysBetween("2026-02-30", "2026-03-01")).toThrow(RangeError);
  });
});
