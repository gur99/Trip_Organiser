/**
 * Membership reads shared by Server Components (initial render) and the client data
 * layer (refetches). Every read goes through RLS with the caller's own session; the
 * functions take the Supabase client to use.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { TripSignal } from "@/domain/trip-signals";
import { AVATAR_BUCKET } from "@/features/profile/avatar";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;
export type TripRole = Database["public"]["Enums"]["trip_role"];

export interface Participant {
  userId: string;
  role: TripRole;
  joinedAt: string;
  displayName: string;
  /** A short-lived signed URL of the current photo, or null. */
  avatarUrl: string | null;
  /** Only ever set in the Owner's own view (enforced by trip_participants). */
  email: string | null;
}

export interface InviteLink {
  id: string;
  createdAt: string;
  expiresAt: string;
  useCount: number;
}

/** Query keys: one per area, so a signal invalidates only what changed (D41). */
export const tripKeys = {
  all: (tripId: string) => ["trip", tripId] as const,
  signal: (tripId: string) => ["trip", tripId, "signal"] as const,
  participants: (tripId: string) => ["trip", tripId, "participants"] as const,
  invites: (tripId: string) => ["trip", tripId, "invites"] as const,
  tasks: (tripId: string) => ["trip", tripId, "tasks"] as const,
  equipment: (tripId: string) => ["trip", tripId, "equipment"] as const,
};

const SIGNED_URL_SECONDS = 10 * 60;

/** The trip's change counters, or null when the caller cannot see the trip (any more). */
export async function fetchTripSignal(
  supabase: Client,
  tripId: string,
): Promise<TripSignal | null> {
  const { data, error } = await supabase
    .from("trip_signals")
    .select(
      "details_version, members_version, tasks_version, equipment_version",
    )
    .eq("trip_id", tripId)
    .maybeSingle();
  if (error) throw error;
  return data
    ? {
        detailsVersion: data.details_version,
        membersVersion: data.members_version,
        tasksVersion: data.tasks_version,
        equipmentVersion: data.equipment_version,
      }
    : null;
}

/** Everyone in the trip, Owner first. Empty for non-members and revoked sessions. */
export async function fetchParticipants(
  supabase: Client,
  tripId: string,
): Promise<Participant[]> {
  const { data, error } = await supabase.rpc("trip_participants", {
    p_trip_id: tripId,
  });
  if (error) throw error;

  // Co-participants may read each other's current photo (storage policy, D43).
  const paths = data.flatMap((row) =>
    row.avatar_path ? [row.avatar_path] : [],
  );
  const urls = new Map<string, string>();
  if (paths.length > 0) {
    const { data: signed } = await supabase.storage
      .from(AVATAR_BUCKET)
      .createSignedUrls(paths, SIGNED_URL_SECONDS);
    for (const entry of signed ?? []) {
      if (entry.path && entry.signedUrl && !entry.error) {
        urls.set(entry.path, entry.signedUrl);
      }
    }
  }

  return data.map((row) => ({
    userId: row.user_id,
    role: row.role,
    joinedAt: row.joined_at,
    displayName: row.display_name,
    avatarUrl: row.avatar_path ? (urls.get(row.avatar_path) ?? null) : null,
    email: row.email,
  }));
}

/**
 * The trip's active links (unrevoked, unexpired), newest first. RLS returns links
 * only to the Owner; a link's token can never be read again.
 */
export async function fetchActiveInvites(
  supabase: Client,
  tripId: string,
): Promise<InviteLink[]> {
  const { data, error } = await supabase
    .from("trip_invites")
    .select("id, created_at, expires_at, use_count")
    .eq("trip_id", tripId)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    useCount: row.use_count,
  }));
}
