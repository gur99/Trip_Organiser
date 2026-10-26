import "server-only";

import { tripIdSchema } from "@/features/trips/schemas";
import { createClient } from "@/lib/supabase/server";

import { countPersonalItems, fetchPersonalItems } from "./personal-equipment";

/**
 * Initial data for the client data layer, read with the request's own session.
 * `userId` is the signed-in user's own id (the page's profile); RLS returns nothing
 * for anyone else's list regardless.
 */
export async function getPersonalItems(tripId: string, userId: string) {
  if (!tripIdSchema.safeParse(tripId).success) return [];
  return fetchPersonalItems(await createClient(), tripId, userId);
}

/** The signed-in user's own item count (leave and trip-deletion dialogs, D54). */
export async function getOwnPersonalItemCount(tripId: string, userId: string) {
  if (!tripIdSchema.safeParse(tripId).success) return 0;
  return countPersonalItems(await createClient(), tripId, userId);
}
