"use server";

import { isLocale } from "@/domain/locale";
import { getCurrentUser, requireActiveUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { writeLocaleCookie } from "./locale-cookie";
import { saveLocalePreference } from "./preference";

/**
 * Saves an explicit language choice. Signed-in users get it saved to their profile
 * (all devices); everyone gets it on this device. Changing cookies in a Server
 * Action re-renders the route, so `<html lang dir>` and the messages update together.
 */
export async function setLocale(locale: unknown): Promise<void> {
  if (!isLocale(locale)) {
    throw new Error("Unsupported locale");
  }

  if (await getCurrentUser()) {
    // Signed in: the session must still be active (redirects if it was revoked).
    const user = await requireActiveUser();
    await saveLocalePreference(await createClient(), user.id, locale);
  } else {
    await writeLocaleCookie(locale);
  }
}
