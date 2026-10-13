import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

import { supabaseSecretKey, supabaseUrl } from "./env";

/** Test-only admin client (secret key from .env.e2e.local). Bypasses RLS. */
function admin() {
  return createClient(supabaseUrl(), supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function uniqueEmail(prefix: string) {
  return `${prefix}-${randomUUID().slice(0, 8)}@example.test`;
}

export const TEST_PASSWORD = "Trip-Organizer-e2e-1!";

export interface TestUser {
  id: string;
  email: string;
  password: string;
  displayName: string;
}

/** Creates a confirmed user, optionally already onboarded with a saved language. */
export async function createUser(
  options: {
    prefix?: string;
    displayName?: string;
    locale?: "en" | "he" | null;
    onboarded?: boolean;
    /** false creates an account that still awaits email confirmation (no email is sent). */
    confirmed?: boolean;
  } = {},
): Promise<TestUser> {
  const email = uniqueEmail(options.prefix ?? "user");
  const displayName = options.displayName ?? "Test Traveler";
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: options.confirmed ?? true,
    user_metadata: {
      display_name: displayName,
      ...(options.locale ? { locale: options.locale } : {}),
    },
  });
  if (error || !data.user) throw error ?? new Error("createUser failed");

  if (options.onboarded ?? true) {
    const { error: updateError } = await admin()
      .from("profiles")
      .update({ onboarded_at: new Date().toISOString() })
      .eq("id", data.user.id);
    if (updateError) throw updateError;
  }
  return { id: data.user.id, email, password: TEST_PASSWORD, displayName };
}

export async function getProfile(userId: string) {
  const { data, error } = await admin()
    .from("profiles")
    .select("display_name, preferred_locale, avatar_path, onboarded_at")
    .eq("id", userId)
    .single();
  if (error) throw error;
  return data;
}

export async function findUserIdByEmail(email: string): Promise<string> {
  const { data, error } = await admin().auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const user = data.users.find((candidate) => candidate.email === email);
  if (!user) throw new Error(`No user ${email}`);
  return user.id;
}

/** Simulates a password change made elsewhere: every session of the user is revoked. */
export async function changePasswordElsewhere(
  userId: string,
  password = "Changed-elsewhere-7!",
) {
  const { error } = await admin().auth.admin.updateUserById(userId, {
    password,
  });
  if (error) throw error;
  return password;
}
