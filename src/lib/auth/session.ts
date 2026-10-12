import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import {
  ONBOARDING_PATH,
  SESSION_ENDED_PATH,
  signInPathFor,
} from "@/domain/auth-routes";
import type { Locale } from "@/domain/locale";
import { createClient } from "@/lib/supabase/server";

export interface CurrentUser {
  id: string;
  email: string;
}

export interface Profile {
  id: string;
  displayName: string;
  avatarPath: string | null;
  preferredLocale: Locale | null;
  onboarded: boolean;
}

/**
 * The verified signed-in user for this request, or null. `getClaims()` checks
 * the token signature, so this is safe for authorization decisions. Cached per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
  };
});

/** The signed-in user's profile (RLS limits this to their own row). Cached per request. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_path, preferred_locale, onboarded_at")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    displayName: data.display_name,
    avatarPath: data.avatar_path,
    preferredLocale: data.preferred_locale,
    onboarded: data.onboarded_at !== null,
  };
});

/**
 * True when the browser holds a correctly signed token but its session was revoked
 * (for example after a password change on any device). RLS then hides the profile.
 */
export async function isSessionRevoked(): Promise<boolean> {
  return Boolean(await getCurrentUser()) && !(await getCurrentProfile());
}

/** Use in protected layouts/pages: guarantees a signed-in, onboarded user. */
export async function requireOnboardedProfile(currentPath: string) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect(
      (await getCurrentUser())
        ? SESSION_ENDED_PATH
        : signInPathFor(currentPath),
    );
  }
  if (!profile.onboarded) redirect(ONBOARDING_PATH);
  return profile;
}
