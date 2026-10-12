import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseEnv } from "./env";

/** Supabase client for Client Components. Acts as the signed-in user, so RLS applies. */
export function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  return createBrowserClient(url, publishableKey);
}
