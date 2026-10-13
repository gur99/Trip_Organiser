import { createBrowserClient } from "@supabase/ssr";

import type { Database } from "./database.types";

import { getSupabaseEnv } from "./env";

/** Supabase client for Client Components. Acts as the signed-in user, so RLS applies. */
export function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  return createBrowserClient<Database>(url, publishableKey);
}
