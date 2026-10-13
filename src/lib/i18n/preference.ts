import "server-only";

import { isLocale, type Locale } from "@/domain/locale";
import type { createClient } from "@/lib/supabase/server";

import { readLocaleCookie, writeLocaleCookie } from "./locale-cookie";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Saves a language choice for a signed-in user: the profile (source of truth across
 * devices), the auth metadata (so Auth emails use the same language), and this
 * device's cookie.
 */
export async function saveLocalePreference(
  supabase: ServerClient,
  userId: string,
  locale: Locale,
) {
  const { data, error } = await supabase
    .from("profiles")
    .update({ preferred_locale: locale })
    .eq("id", userId)
    .select("id");
  if (error) throw error;
  // No row: the session was revoked (RLS). Nothing is saved; the caller's page
  // load will send the user to sign in again.
  if (!data?.length) return;

  await supabase.auth.updateUser({ data: { locale } });
  await writeLocaleCookie(locale);
}

/**
 * After signing in on a device: a saved profile language wins and is copied to this
 * device's cookie. If the profile has none yet, an explicit choice made on this
 * device before signing in is saved to the profile.
 */
export async function syncLocaleAfterSignIn(
  supabase: ServerClient,
  userId: string,
) {
  const { data } = await supabase
    .from("profiles")
    .select("preferred_locale")
    .eq("id", userId)
    .maybeSingle();

  if (data?.preferred_locale) {
    await writeLocaleCookie(data.preferred_locale);
    return;
  }
  const cookieLocale = await readLocaleCookie();
  if (isLocale(cookieLocale)) {
    await saveLocalePreference(supabase, userId, cookieLocale);
  }
}
