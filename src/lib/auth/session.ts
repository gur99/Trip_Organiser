import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import {
  ONBOARDING_PATH,
  SESSION_ENDED_PATH,
  SIGN_IN_PATH,
  signInPathFor,
} from "@/domain/auth-routes";
import type { Locale } from "@/domain/locale";
import { createClient } from "@/lib/supabase/server";

import { clearSessionCookies } from "./clear-session";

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

/**
 * For Server Actions (it may clear cookies) and other protected operations: a signed-in user whose
 * session is still active. The token signature alone is not enough (a revoked
 * session keeps a valid signature until it expires), so this also requires the
 * profile to be visible through RLS, which checks the session. Redirects otherwise.
 */
export async function requireActiveUser(): Promise<
  CurrentUser & { profile: Profile }
> {
  const user = await getCurrentUser();
  if (!user) redirect(SIGN_IN_PATH);
  const profile = await getCurrentProfile();
  if (!profile) {
    // Server Actions may change cookies: drop the dead session right away.
    await clearSessionCookies();
    redirect(SESSION_ENDED_PATH);
  }
  return { ...user, profile };
}

/**
 * For Server Actions after a write was refused or matched no rows: re-checks the
 * session without the per-request cache. If it was revoked meanwhile, the session
 * ends (cookies cleared, redirect) instead of the write being reported as a
 * normal failure. Returns when the session is still active.
 */
export async function endSessionIfRevoked(): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id").maybeSingle();
  if (!data) {
    await clearSessionCookies();
    redirect(SESSION_ENDED_PATH);
  }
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
