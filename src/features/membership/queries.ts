import "server-only";

import type { TripRole } from "@/features/trips/queries";
import { tripIdSchema } from "@/features/trips/schemas";
import { createClient } from "@/lib/supabase/server";

export interface Participant {
  userId: string;
  role: TripRole;
  joinedAt: string;
  displayName: string;
  avatarPath: string | null;
  /** Only ever set for the Owner's own view (enforced by trip_participants). */
  email: string | null;
}

/** Everyone in the trip, Owner first. Empty for non-members and revoked sessions. */
export async function getParticipants(tripId: string): Promise<Participant[]> {
  if (!tripIdSchema.safeParse(tripId).success) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("trip_participants", {
    p_trip_id: tripId,
  });
  if (error) throw error;
  return data.map((row) => ({
    userId: row.user_id,
    role: row.role,
    joinedAt: row.joined_at,
    displayName: row.display_name,
    avatarPath: row.avatar_path,
    email: row.email,
  }));
}

export interface InviteLink {
  id: string;
  createdAt: string;
  expiresAt: string;
  useCount: number;
  lastUsedAt: string | null;
}

/**
 * The trip's active links (unrevoked and unexpired), newest first. RLS returns
 * links only to the Owner; the token is never available again.
 */
export async function getActiveInvites(tripId: string): Promise<InviteLink[]> {
  if (!tripIdSchema.safeParse(tripId).success) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trip_invites")
    .select("id, created_at, expires_at, use_count, last_used_at")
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
    lastUsedAt: row.last_used_at,
  }));
}
