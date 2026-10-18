"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { HOME_PATH, SESSION_ENDED_PATH } from "@/domain/auth-routes";
import { INVITE_PATH } from "@/domain/invite";
import { isLocale } from "@/domain/locale";
import {
  displayNameSchema,
  fieldErrors,
  type ValidationKey,
} from "@/features/auth/schemas";
import { readInviteCookie } from "@/features/membership/invite-cookie";
import { clearSessionCookies } from "@/lib/auth/clear-session";
import { requireActiveUser } from "@/lib/auth/session";
import { saveLocalePreference } from "@/lib/i18n/preference";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { AVATAR_BUCKET, isOwnAvatarPath } from "./avatar";

export interface ProfileFormState {
  status: "idle" | "error" | "success";
  fieldErrors?: Record<string, ValidationKey>;
  errorKey?: "unexpected";
  displayName?: string;
}

type ProfileUpdate = Database["public"]["Tables"]["profiles"]["Update"];

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * Updates the signed-in user's profile. RLS silently matches no row when the
 * session was revoked between the check and the write; that is treated as a
 * session ending, never reported as success.
 */
async function updateOwnProfile(userId: string, changes: ProfileUpdate) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update(changes)
    .eq("id", userId)
    .select("id");
  if (error) return { ok: false as const, supabase };
  if (!data?.length) {
    await clearSessionCookies();
    redirect(SESSION_ENDED_PATH);
  }
  return { ok: true as const, supabase };
}

export async function updateDisplayName(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const user = await requireActiveUser();
  const displayName = text(formData, "displayName");
  const parsed = displayNameSchema.safeParse(displayName);
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: { displayName: fieldErrors(parsed.error).form },
      displayName,
    };
  }

  const result = await updateOwnProfile(user.id, { display_name: parsed.data });
  if (!result.ok)
    return { status: "error", errorKey: "unexpected", displayName };

  revalidatePath("/", "layout");
  return { status: "success", displayName: parsed.data };
}

export async function completeOnboarding(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const user = await requireActiveUser();
  const displayName = text(formData, "displayName");
  const parsed = displayNameSchema.safeParse(displayName);
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: { displayName: fieldErrors(parsed.error).form },
      displayName,
    };
  }
  const locale = text(formData, "locale");

  const result = await updateOwnProfile(user.id, {
    display_name: parsed.data,
    onboarded_at: new Date().toISOString(),
  });
  if (!result.ok)
    return { status: "error", errorKey: "unexpected", displayName };

  // Confirming the language on this screen counts as an explicit choice.
  if (isLocale(locale))
    await saveLocalePreference(result.supabase, user.id, locale);

  // New accounts created from an invitation link continue to the invitation.
  redirect((await readInviteCookie()) ? INVITE_PATH : HOME_PATH);
}

/**
 * Points the profile at a freshly uploaded avatar and removes the previous file.
 * The path is checked here and by a database constraint: only the user's own folder.
 */
export async function saveAvatar(path: string): Promise<{ ok: boolean }> {
  const user = await requireActiveUser();
  if (!isOwnAvatarPath(path, user.id)) return { ok: false };

  const previousPath = user.profile.avatarPath;
  const result = await updateOwnProfile(user.id, { avatar_path: path });
  if (!result.ok) return { ok: false };

  if (previousPath && previousPath !== path) {
    await result.supabase.storage.from(AVATAR_BUCKET).remove([previousPath]);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeAvatar(): Promise<{ ok: boolean }> {
  const user = await requireActiveUser();
  const previousPath = user.profile.avatarPath;

  const result = await updateOwnProfile(user.id, { avatar_path: null });
  if (!result.ok) return { ok: false };

  if (previousPath) {
    await result.supabase.storage.from(AVATAR_BUCKET).remove([previousPath]);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
