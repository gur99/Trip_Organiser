import "server-only";

import { tripIdSchema } from "@/features/trips/schemas";
import { createClient } from "@/lib/supabase/server";

import { fetchEquipment, fetchTemplates } from "./equipment";

/** Initial data for the client data layer, read with the request's own session. */
export async function getEquipment(tripId: string) {
  if (!tripIdSchema.safeParse(tripId).success) return [];
  return fetchEquipment(await createClient(), tripId);
}

export async function getTemplates() {
  return fetchTemplates(await createClient());
}
