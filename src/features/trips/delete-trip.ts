import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { TRIP_COVERS_BUCKET } from "./cover";
import { deletionErrorCode } from "./errors";

/**
 * Permanent trip deletion (D10, D22, D34), always with the Owner's own session.
 *
 * 1. begin_trip_deletion re-checks the Owner and the typed name and marks the trip.
 *    From then on the database refuses new cover files, so the set of files can
 *    only shrink.
 * 2. Every file under "trip-covers/<trip id>/" is removed through the Storage API
 *    (Postgres does not allow deleting storage rows directly).
 * 3. delete_trip deletes the trip and all of its rows in one transaction. It
 *    refuses while files remain, so a trip is never deleted with files left behind.
 *
 * Every step is idempotent: after any failure the Owner can simply try again.
 * No framework imports, so the failure matrix is testable with real or fake ports.
 */

export type DeleteTripOutcome =
  | { status: "deleted" }
  /** Missing, deleted already, or not a member: deliberately indistinguishable. */
  | { status: "notFound" }
  | { status: "notOwner" }
  | { status: "nameMismatch" }
  | { status: "failed"; stage: "start" | "files" | "database" };

interface RpcError {
  code?: string;
  message?: string;
}

/** The operations deletion needs. Implemented with Supabase below; faked in tests. */
export interface TripDeletionPorts {
  beginDeletion(tripId: string, confirmName: string): Promise<RpcError | null>;
  /** Names (without the folder) of up to `limit` files in the trip's folder, or null on error. */
  listFiles(tripId: string, limit: number): Promise<string[] | null>;
  /** Removes files by full path; returns how many were removed, or null on error. */
  removeFiles(paths: string[]): Promise<number | null>;
  deleteTrip(tripId: string, confirmName: string): Promise<RpcError | null>;
}

export function supabaseDeletionPorts(
  supabase: SupabaseClient<Database>,
): TripDeletionPorts {
  const bucket = () => supabase.storage.from(TRIP_COVERS_BUCKET);
  return {
    async beginDeletion(tripId, confirmName) {
      const { error } = await supabase.rpc("begin_trip_deletion", {
        p_trip_id: tripId,
        p_confirm_name: confirmName,
      });
      return error;
    },
    async listFiles(tripId, limit) {
      const { data, error } = await bucket().list(tripId, { limit });
      if (error || !data) return null;
      return data.map((file) => file.name);
    },
    async removeFiles(paths) {
      const { data, error } = await bucket().remove(paths);
      if (error || !data) return null;
      return data.length;
    },
    async deleteTrip(tripId, confirmName) {
      const { error } = await supabase.rpc("delete_trip", {
        p_trip_id: tripId,
        p_confirm_name: confirmName,
      });
      return error;
    },
  };
}

const PAGE_SIZE = 100;
/** Upper bound on sweep rounds; a trip has only a handful of files. */
const MAX_PAGES = 50;

/** Removes every file in the trip's folder. Returns false if anything failed. */
export async function removeTripFiles(
  ports: TripDeletionPorts,
  tripId: string,
): Promise<boolean> {
  for (let page = 0; page < MAX_PAGES; page++) {
    // Always list from the start: each round removes what the previous one listed.
    const names = await ports.listFiles(tripId, PAGE_SIZE);
    if (names === null) return false;
    if (names.length === 0) return true;
    const removed = await ports.removeFiles(
      names.map((name) => `${tripId}/${name}`),
    );
    // Nothing removed means we are not allowed to: stop instead of looping.
    if (!removed) return false;
  }
  return false;
}

function outcomeFor(
  error: RpcError,
  stage: "start" | "database",
): DeleteTripOutcome {
  switch (deletionErrorCode(error)) {
    case "trip_not_found":
      return { status: "notFound" };
    case "not_owner":
      return { status: "notOwner" };
    case "confirmation_mismatch":
      return { status: "nameMismatch" };
    default:
      return { status: "failed", stage };
  }
}

export async function deleteTripWithFiles(
  ports: TripDeletionPorts,
  tripId: string,
  confirmName: string,
): Promise<DeleteTripOutcome> {
  const startError = await ports.beginDeletion(tripId, confirmName);
  if (startError) return outcomeFor(startError, "start");

  if (!(await removeTripFiles(ports, tripId))) {
    return { status: "failed", stage: "files" };
  }

  const deleteError = await ports.deleteTrip(tripId, confirmName);
  if (!deleteError) return { status: "deleted" };

  // Safety net: the row lock means the sweep already saw every file, and new ones
  // are refused. If files remain anyway, sweep once more and retry once.
  if (deletionErrorCode(deleteError) === "files_remaining") {
    if (!(await removeTripFiles(ports, tripId))) {
      return { status: "failed", stage: "files" };
    }
    const retryError = await ports.deleteTrip(tripId, confirmName);
    return retryError
      ? outcomeFor(retryError, "database")
      : { status: "deleted" };
  }
  return outcomeFor(deleteError, "database");
}
