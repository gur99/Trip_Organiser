/**
 * Public Supabase connection settings. The publishable key is safe to expose:
 * every table is protected by Row Level Security. The service-role key must
 * never be read here or in any client code.
 */
export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "Missing Supabase environment variables. Copy .env.example to .env.local and fill in the values from `npm run db:status`.",
    );
  }
  return { url, publishableKey };
}
