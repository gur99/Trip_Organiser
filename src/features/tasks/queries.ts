import "server-only";

import { tripIdSchema } from "@/features/trips/schemas";
import { createClient } from "@/lib/supabase/server";

import { fetchTasks } from "./tasks";

/** Initial data for the client data layer, read with the request's own session. */
export async function getTasks(tripId: string) {
  if (!tripIdSchema.safeParse(tripId).success) return [];
  return fetchTasks(await createClient(), tripId);
}
