"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { HOME_PATH, SIGN_IN_PATH } from "@/domain/auth-routes";
import { isLocale } from "@/domain/locale";
import {
  displayNameSchema,
  fieldErrors,
  type ValidationKey,
} from "@/features/auth/schemas";
import { getCurrentUser } from "@/lib/auth/session";
import { saveLocalePreference } from "@/lib/i18n/preference";
import { createClient } from "@/lib/supabase/server";

import { AVATAR_BUCKET, isOwnAvatarPath } from "./avatar";

export interface ProfileFormState {
  status: "idle" | "error" | "success";
  fieldErrors?: Record<string, ValidationKey>;
  errorKey?: "unexpected";
  displayName?: string;
}

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user;
}

export async function updateDisplayName(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const user = await requireUser();
  const displayName = text(formData, "displayName");
  const parsed = displayNameSchema.safeParse(displayName);
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: { displayName: fieldErrors(parsed.error).form },
      displayName,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data })
    .eq("id", user.id);
  if (error) return { status: "error", errorKey: "unexpected", displayName };

  revalidatePath("/", "layout");
  return { status: "success", displayName: parsed.data };
}

export async function completeOnboarding(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const user = await requireUser();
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

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data,
      onboarded_at: new Date().toISOString(),
    })
    .eq("id", user.id);
  if (error) return { status: "error", errorKey: "unexpected", displayName };

  // Confirming the language on this screen counts as an explicit choice.
  if (isLocale(locale)) await saveLocalePreference(supabase, user.id, locale);

  redirect(HOME_PATH);
}

/**
 * Points the profile at a freshly uploaded avatar and removes the previous file.
 * The path is checked here and by a database constraint: only the user's own folder.
 */
export async function saveAvatar(path: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!isOwnAvatarPath(path, user.id)) return { ok: false };

  const supabase = await createClient();
  const { data: previous } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", user.id)
    .single();

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_path: path })
    .eq("id", user.id);
  if (error) return { ok: false };

  if (previous?.avatar_path && previous.avatar_path !== path) {
    await supabase.storage.from(AVATAR_BUCKET).remove([previous.avatar_path]);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeAvatar(): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: previous } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", user.id)
    .single();

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_path: null })
    .eq("id", user.id);
  if (error) return { ok: false };

  if (previous?.avatar_path) {
    await supabase.storage.from(AVATAR_BUCKET).remove([previous.avatar_path]);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
