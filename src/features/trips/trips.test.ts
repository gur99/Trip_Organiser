import { describe, expect, it } from "vitest";

import { fieldErrors } from "@/features/auth/schemas";

import { coverFiles, isCoverPrefixOf, newCoverPrefix } from "./cover";
import { deleteTripWithFiles, type TripDeletionPorts } from "./delete-trip";
import { deletionErrorCode, tripWriteError } from "./errors";
import {
  type TripFormValues,
  tripDetailsSchema,
  type TripValidationKey,
} from "./schemas";

const valid: TripFormValues = {
  name: "Negev Trek",
  destination: "Mitzpe Ramon",
  description: "Three days in the desert",
  startDate: "2026-11-01",
  endDate: "2026-11-03",
  timezone: "Asia/Jerusalem",
  tripType: "hiking",
  customTypeLabel: "",
};

const errorsOf = (values: Partial<TripFormValues>) => {
  const result = tripDetailsSchema.safeParse({ ...valid, ...values });
  return result.success ? {} : fieldErrors<TripValidationKey>(result.error);
};

describe("tripDetailsSchema", () => {
  it("accepts a complete trip", () => {
    expect(tripDetailsSchema.parse(valid)).toEqual({
      ...valid,
      customTypeLabel: null,
    });
  });

  it("trims and NFC-normalizes text, and turns empty optional fields into null", () => {
    const parsed = tripDetailsSchema.parse({
      ...valid,
      name: "  Café Crawl ",
      destination: "   ",
      description: "",
      tripType: "",
    });
    expect(parsed.name).toBe("Café Crawl");
    expect(parsed.name).toBe(parsed.name.normalize("NFC"));
    expect(parsed.destination).toBeNull();
    expect(parsed.description).toBeNull();
    expect(parsed.tripType).toBeNull();
  });

  it("requires a name and limits its length in characters, not UTF-16 units", () => {
    expect(errorsOf({ name: "   " })).toEqual({ name: "nameRequired" });
    expect(errorsOf({ name: "x".repeat(101) })).toEqual({
      name: "nameTooLong",
    });
    // 100 emoji are 200 UTF-16 units but 100 characters, which Postgres accepts.
    expect(errorsOf({ name: "🏕".repeat(100) })).toEqual({});
    expect(errorsOf({ name: "טיול לנגב" })).toEqual({});
  });

  it("limits optional text", () => {
    expect(errorsOf({ destination: "x".repeat(201) })).toEqual({
      destination: "destinationTooLong",
    });
    expect(errorsOf({ description: "x".repeat(2001) })).toEqual({
      description: "descriptionTooLong",
    });
  });

  it("requires valid dates with the end on or after the start", () => {
    expect(errorsOf({ startDate: "" })).toEqual({
      startDate: "startDateRequired",
    });
    expect(errorsOf({ endDate: "" })).toEqual({ endDate: "endDateRequired" });
    expect(errorsOf({ startDate: "2026-02-30" })).toEqual({
      startDate: "dateInvalid",
    });
    expect(errorsOf({ endDate: "2026-10-31" })).toEqual({
      endDate: "endBeforeStart",
    });
    expect(
      errorsOf({ endDate: "2026-11-01", startDate: "2026-11-01" }),
    ).toEqual({});
  });

  it("has no fixed year range and no maximum length", () => {
    expect(
      errorsOf({ startDate: "1850-01-01", endDate: "2350-12-31" }),
    ).toEqual({});
    expect(
      errorsOf({ startDate: "0001-01-01", endDate: "9999-12-31" }),
    ).toEqual({});
    expect(errorsOf({ endDate: "10000-01-01" })).toEqual({
      endDate: "dateInvalid",
    });
  });

  it("accepts IANA zone names and rejects anything else", () => {
    expect(errorsOf({ timezone: "America/Argentina/Buenos_Aires" })).toEqual(
      {},
    );
    expect(errorsOf({ timezone: "UTC" })).toEqual({});
    expect(errorsOf({ timezone: "Etc/GMT+3" })).toEqual({});
    for (const timezone of [
      "",
      "../etc/passwd",
      "Asia/Jeru salem",
      "x".repeat(65),
    ]) {
      expect(errorsOf({ timezone })).toEqual({ timezone: "timezoneInvalid" });
    }
  });

  it("validates the trip type and the custom label", () => {
    expect(errorsOf({ tripType: "boat" as never })).toEqual({
      tripType: "tripTypeInvalid",
    });
    expect(errorsOf({ tripType: "custom", customTypeLabel: " " })).toEqual({
      customTypeLabel: "customTypeLabelRequired",
    });
    expect(
      errorsOf({ tripType: "custom", customTypeLabel: "x".repeat(41) }),
    ).toEqual({ customTypeLabel: "customTypeLabelTooLong" });
    expect(
      tripDetailsSchema.parse({
        ...valid,
        tripType: "custom",
        customTypeLabel: " Birdwatching ",
      }).customTypeLabel,
    ).toBe("Birdwatching");
  });

  it("drops a label that belongs to no custom type", () => {
    expect(
      tripDetailsSchema.parse({ ...valid, customTypeLabel: "Leftover" })
        .customTypeLabel,
    ).toBeNull();
  });
});

describe("tripWriteError", () => {
  it("maps constraint violations to the matching field", () => {
    expect(
      tripWriteError({
        code: "23514",
        message:
          'new row for relation "trips" violates check constraint "trips_dates_order"',
      }),
    ).toEqual({ fieldErrors: { endDate: "endBeforeStart" } });
    expect(
      tripWriteError({ code: "23514", message: "trips_timezone_valid" }),
    ).toEqual({ fieldErrors: { timezone: "timezoneInvalid" } });
  });

  it("recognizes a trip that is being deleted", () => {
    expect(
      tripWriteError({ code: "55000", message: "trip_deletion_in_progress" }),
    ).toEqual({ errorKey: "deletionInProgress" });
  });

  it("never exposes unknown database messages", () => {
    expect(
      tripWriteError({ code: "XX000", message: "internal details" }),
    ).toEqual({ errorKey: "unexpected" });
  });
});

describe("deletionErrorCode", () => {
  it("recognizes only the RPC's own codes", () => {
    expect(deletionErrorCode({ message: "not_owner" })).toBe("not_owner");
    expect(deletionErrorCode({ message: "files_remaining" })).toBe(
      "files_remaining",
    );
    expect(deletionErrorCode({ message: "permission denied" })).toBeNull();
    expect(deletionErrorCode(null)).toBeNull();
  });
});

describe("cover paths", () => {
  const tripId = "71000000-0000-4000-8000-000000000001";

  it("uses a fresh prefix per upload inside the trip's folder", () => {
    const prefix = newCoverPrefix(tripId);
    expect(isCoverPrefixOf(prefix, tripId)).toBe(true);
    expect(newCoverPrefix(tripId)).not.toBe(prefix);
    expect(coverFiles(prefix)).toEqual([
      `${prefix}-cover.webp`,
      `${prefix}-thumb.webp`,
    ]);
  });

  it("rejects prefixes outside the trip's folder", () => {
    const other = "72000000-0000-4000-8000-000000000002";
    expect(isCoverPrefixOf(newCoverPrefix(other), tripId)).toBe(false);
    expect(isCoverPrefixOf(`${tripId}/../${other}/x`, tripId)).toBe(false);
    expect(isCoverPrefixOf(`${tripId}/cover`, tripId)).toBe(false);
  });
});

describe("deleteTripWithFiles (failure matrix)", () => {
  const tripId = "72000000-0000-4000-8000-000000000002";

  /** In-memory stand-in for the database + storage, with switchable failures. */
  function fakeBackend(fileCount: number) {
    const state = {
      trip: true,
      marked: false,
      files: new Set(
        Array.from({ length: fileCount }, (_, i) => `f${i}-cover.webp`),
      ),
      failBegin: false,
      failList: false,
      failRemove: false,
      failDelete: false,
      calls: [] as string[],
    };
    const ports: TripDeletionPorts = {
      async beginDeletion(_id, name) {
        state.calls.push("begin");
        if (state.failBegin) return { message: "connection lost" };
        if (!state.trip) return { message: "trip_not_found" };
        if (name !== "Galilee") return { message: "confirmation_mismatch" };
        state.marked = true;
        return null;
      },
      async listFiles(_id, limit) {
        state.calls.push("list");
        if (state.failList) return null;
        return [...state.files].slice(0, limit);
      },
      async removeFiles(paths) {
        state.calls.push("remove");
        if (state.failRemove) return null;
        for (const path of paths) state.files.delete(path.split("/")[1]);
        return paths.length;
      },
      async deleteTrip() {
        state.calls.push("delete");
        if (state.failDelete) return { message: "connection lost" };
        if (!state.trip) return { message: "trip_not_found" };
        if (!state.marked) return { message: "deletion_not_started" };
        if (state.files.size) return { message: "files_remaining" };
        state.trip = false;
        return null;
      },
    };
    return { state, ports };
  }

  it("removes files first, then the trip", async () => {
    const { state, ports } = fakeBackend(3);
    expect(await deleteTripWithFiles(ports, tripId, "Galilee")).toEqual({
      status: "deleted",
    });
    expect(state.files.size).toBe(0);
    expect(state.trip).toBe(false);
    expect(state.calls).toEqual(["begin", "list", "remove", "list", "delete"]);
  });

  it("pages through many files", async () => {
    const { state, ports } = fakeBackend(250);
    expect(await deleteTripWithFiles(ports, tripId, "Galilee")).toEqual({
      status: "deleted",
    });
    expect(state.files.size).toBe(0);
    expect(state.calls.filter((call) => call === "remove")).toHaveLength(3);
  });

  it("touches nothing when the name is wrong", async () => {
    const { state, ports } = fakeBackend(2);
    expect(await deleteTripWithFiles(ports, tripId, "Galile")).toEqual({
      status: "nameMismatch",
    });
    expect(state.files.size).toBe(2);
    expect(state.calls).toEqual(["begin"]);
  });

  it("storage failure: the trip stays intact and a retry finishes", async () => {
    const { state, ports } = fakeBackend(2);
    state.failRemove = true;
    expect(await deleteTripWithFiles(ports, tripId, "Galilee")).toEqual({
      status: "failed",
      stage: "files",
    });
    expect(state.trip).toBe(true);
    expect(state.calls).not.toContain("delete");

    state.failRemove = false;
    expect(await deleteTripWithFiles(ports, tripId, "Galilee")).toEqual({
      status: "deleted",
    });
    expect(state.files.size).toBe(0);
  });

  it("listing failure is reported as a storage failure", async () => {
    const { state, ports } = fakeBackend(1);
    state.failList = true;
    expect(await deleteTripWithFiles(ports, tripId, "Galilee")).toEqual({
      status: "failed",
      stage: "files",
    });
    expect(state.trip).toBe(true);
  });

  it("database failure after storage succeeded: the trip stays intact and a retry finishes", async () => {
    const { state, ports } = fakeBackend(2);
    state.failDelete = true;
    expect(await deleteTripWithFiles(ports, tripId, "Galilee")).toEqual({
      status: "failed",
      stage: "database",
    });
    expect(state.trip).toBe(true);
    expect(state.files.size).toBe(0);

    state.failDelete = false;
    expect(await deleteTripWithFiles(ports, tripId, "Galilee")).toEqual({
      status: "deleted",
    });
  });

  it("start failure leaves everything untouched", async () => {
    const { state, ports } = fakeBackend(1);
    state.failBegin = true;
    expect(await deleteTripWithFiles(ports, tripId, "Galilee")).toEqual({
      status: "failed",
      stage: "start",
    });
    expect(state.files.size).toBe(1);
  });

  it("sweeps again if files remain at the last step", async () => {
    const { state, ports } = fakeBackend(1);
    const realList = ports.listFiles;
    let listed = 0;
    // The first listing misses a file (the database still reports it).
    ports.listFiles = async (id, limit) =>
      listed++ === 0 ? [] : realList(id, limit);
    expect(await deleteTripWithFiles(ports, tripId, "Galilee")).toEqual({
      status: "deleted",
    });
    expect(state.files.size).toBe(0);
  });

  it("a repeated deletion (response lost) reports not found", async () => {
    const { ports } = fakeBackend(1);
    await deleteTripWithFiles(ports, tripId, "Galilee");
    expect(await deleteTripWithFiles(ports, tripId, "Galilee")).toEqual({
      status: "notFound",
    });
  });

  it("stops instead of looping when files cannot be removed", async () => {
    const { state, ports } = fakeBackend(1);
    ports.removeFiles = async () => 0; // e.g. not allowed by Storage policies
    expect(await deleteTripWithFiles(ports, tripId, "Galilee")).toEqual({
      status: "failed",
      stage: "files",
    });
    expect(state.trip).toBe(true);
  });
});
