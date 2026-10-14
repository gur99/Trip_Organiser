import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";

import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { coverFile, thumbFile, TRIP_COVERS_BUCKET } from "./cover";
import { type TripFormValues, type TripType, tripIdSchema } from "./schemas";

export type TripRole = Database["public"]["Enums"]["trip_role"];

export interface Trip {
  id: string;
  name: string;
  description: string | null;
  destination: string | null;
  startDate: string;
  endDate: string;
  timezone: string;
  tripType: TripType | null;
  customTypeLabel: string | null;
  /** "<trip id>/<upload id>", or null when the trip has no cover. */
  coverPrefix: string | null;
  /** Permanent deletion was started but has not finished (a retry completes it). */
  deletionStarted: boolean;
  version: number;
  myRole: TripRole;
  participantCount: number;
}

const COLUMNS =
  "id, name, description, destination_text, start_date, end_date, timezone, trip_type, custom_type_label, cover_path, deletion_started_at, version, my_role, participant_count";

type Row = Pick<
  Database["public"]["Views"]["my_trips"]["Row"],
  | "id"
  | "name"
  | "description"
  | "destination_text"
  | "start_date"
  | "end_date"
  | "timezone"
  | "trip_type"
  | "custom_type_label"
  | "cover_path"
  | "deletion_started_at"
  | "version"
  | "my_role"
  | "participant_count"
>;

/** View columns are typed nullable; the underlying ones are not. */
function toTrip(row: Row): Trip {
  return {
    id: row.id!,
    name: row.name!,
    description: row.description,
    destination: row.destination_text,
    startDate: row.start_date!,
    endDate: row.end_date!,
    timezone: row.timezone!,
    tripType: row.trip_type,
    customTypeLabel: row.custom_type_label,
    coverPrefix: row.cover_path,
    deletionStarted: row.deletion_started_at !== null,
    version: row.version!,
    myRole: row.my_role!,
    participantCount: row.participant_count ?? 1,
  };
}

/** The signed-in user's trips (RLS limits the view to trips they belong to). */
export const getMyTrips = cache(async (): Promise<Trip[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("my_trips").select(COLUMNS);
  if (error) throw error;
  return data.map(toTrip);
});

/**
 * One trip, if the signed-in user is a member. Null for a missing trip, a trip the
 * user cannot see, or a malformed id: callers answer all of them with the same 404.
 */
export async function readTrip(
  supabase: SupabaseClient<Database>,
  tripId: string,
): Promise<Trip | null> {
  if (!tripIdSchema.safeParse(tripId).success) return null;
  const { data, error } = await supabase
    .from("my_trips")
    .select(COLUMNS)
    .eq("id", tripId)
    .maybeSingle();
  if (error) throw error;
  return data ? toTrip(data) : null;
}

/** Cached per request, for layouts and pages. Actions use `readTrip` for fresh data. */
export const getTripForMember = cache(async (tripId: string) =>
  readTrip(await createClient(), tripId),
);

/** The trip's values in the shape of the edit form. */
export function tripFormValues(trip: Trip): TripFormValues {
  return {
    name: trip.name,
    destination: trip.destination ?? "",
    description: trip.description ?? "",
    startDate: trip.startDate,
    endDate: trip.endDate,
    timezone: trip.timezone,
    tripType: trip.tripType ?? "",
    customTypeLabel: trip.customTypeLabel ?? "",
  };
}

/** Signed URL lifetime; like avatars, a signed URL is a short-lived bearer link. */
const SIGNED_URL_SECONDS = 10 * 60;

/**
 * Short-lived signed URLs for trip covers, keyed by trip id, in one request.
 * A missing file (for example after an interrupted deletion) simply has no URL,
 * and the UI shows a placeholder.
 */
export async function getCoverUrls(
  trips: Pick<Trip, "id" | "coverPrefix">[],
  size: "cover" | "thumb",
): Promise<Record<string, string>> {
  const withCover = trips.filter((trip) => trip.coverPrefix);
  if (withCover.length === 0) return {};
  const fileFor = size === "cover" ? coverFile : thumbFile;
  const supabase = await createClient();
  const { data } = await supabase.storage
    .from(TRIP_COVERS_BUCKET)
    .createSignedUrls(
      withCover.map((trip) => fileFor(trip.coverPrefix!)),
      SIGNED_URL_SECONDS,
    );
  const urls: Record<string, string> = {};
  (data ?? []).forEach((entry, index) => {
    if (entry.signedUrl && !entry.error) {
      urls[withCover[index].id] = entry.signedUrl;
    }
  });
  return urls;
}
