import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

import { supabaseSecretKey, supabaseUrl } from "./env";

/** Test-only admin client (secret key from .env.e2e.local). Bypasses RLS. */
function admin() {
  return createClient(supabaseUrl(), supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** A calendar date `offsetDays` from today (UTC), as YYYY-MM-DD. */
export function isoDay(offsetDays: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

/** Seeds a trip owned by `ownerId` (as create_trip would), for tests that need data. */
export async function seedTrip(
  ownerId: string,
  trip: {
    name: string;
    startDate?: string;
    endDate?: string;
    timezone?: string;
    destination?: string;
    tripType?: "camping" | "hiking" | "vacation" | "road_trip" | "custom";
    customTypeLabel?: string;
  },
): Promise<string> {
  const { data, error } = await admin()
    .from("trips")
    .insert({
      name: trip.name,
      start_date: trip.startDate ?? isoDay(30),
      end_date: trip.endDate ?? isoDay(32),
      timezone: trip.timezone ?? "UTC",
      destination_text: trip.destination ?? null,
      trip_type: trip.tripType ?? null,
      custom_type_label: trip.customTypeLabel ?? null,
      created_by: ownerId,
    })
    .select("id")
    .single();
  if (error) throw error;
  await addMember(data.id, ownerId, "owner");
  return data.id;
}

/**
 * Gives a seeded trip a cover, stored like the app's uploader does (a fresh
 * "<trip id>/<upload id>" prefix with a cover and a thumbnail file).
 */
export async function seedCover(tripId: string, image: Buffer) {
  const prefix = `${tripId}/${randomUUID()}`;
  for (const kind of ["cover", "thumb"]) {
    const { error } = await admin()
      .storage.from("trip-covers")
      .upload(`${prefix}-${kind}.webp`, image, { contentType: "image/png" });
    if (error) throw error;
  }
  const { error } = await admin()
    .from("trips")
    .update({ cover_path: prefix })
    .eq("id", tripId);
  if (error) throw error;
}

/** Adds a member directly (specs that are not about invitations). */
export async function addMember(
  tripId: string,
  userId: string,
  role: "owner" | "editor" = "editor",
) {
  const { error } = await admin()
    .from("trip_members")
    .insert({ trip_id: tripId, user_id: userId, role });
  if (error) throw error;
}

export async function getTrip(tripId: string) {
  const { data, error } = await admin()
    .from("trips")
    .select(
      "name, description, destination_text, cover_path, version, trip_type, custom_type_label, start_date, end_date",
    )
    .eq("id", tripId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function findTripIdByName(name: string): Promise<string> {
  const { data, error } = await admin()
    .from("trips")
    .select("id")
    .eq("name", name)
    .single();
  if (error) throw error;
  return data.id;
}

/** Files in the trip's cover folder. */
export async function coverFiles(tripId: string): Promise<string[]> {
  const { data, error } = await admin()
    .storage.from("trip-covers")
    .list(tripId, { limit: 100 });
  if (error) throw error;
  return data.map((file) => file.name);
}

/** The user's role in the trip, or null when they are not a member. */
export async function memberRole(tripId: string, userId: string) {
  const { data, error } = await admin()
    .from("trip_members")
    .select("role")
    .eq("trip_id", tripId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data?.role as "owner" | "editor" | undefined) ?? null;
}
