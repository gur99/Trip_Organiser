import "server-only";

import { tripIdSchema } from "@/features/trips/schemas";
import { createClient } from "@/lib/supabase/server";

import {
  fetchActiveInvites,
  fetchParticipants,
  fetchTripSignal,
} from "./participants";

/** Initial data for the client data layer, read with the request's own session. */
export async function getParticipants(tripId: string) {
  if (!tripIdSchema.safeParse(tripId).success) return [];
  return fetchParticipants(await createClient(), tripId);
}

export async function getActiveInvites(tripId: string) {
  if (!tripIdSchema.safeParse(tripId).success) return [];
  return fetchActiveInvites(await createClient(), tripId);
}

export async function getTripSignal(tripId: string) {
  if (!tripIdSchema.safeParse(tripId).success) return null;
  return fetchTripSignal(await createClient(), tripId);
}
