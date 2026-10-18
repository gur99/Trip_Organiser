"use server";

import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";

import {
  ONBOARDING_PATH,
  safeNextPath,
  SIGN_IN_PATH,
} from "@/domain/auth-routes";
import { clearInviteCookie } from "@/features/membership/invite-cookie";
import { clearSessionCookies } from "@/lib/auth/clear-session";
import {
  getCurrentUser,
  isSessionRevoked,
  requireActiveUser,
} from "@/lib/auth/session";
import { syncLocaleAfterSignIn } from "@/lib/i18n/preference";
import { siteUrl } from "@/lib/site-url";
import { createIsolatedClient } from "@/lib/supabase/isolated";
import { createClient } from "@/lib/supabase/server";

import { type AuthErrorKey, authErrorKey } from "./errors";
import {
  changePasswordSchema,
  fieldErrors,
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  type ValidationKey,
} from "./schemas";

export interface AuthFormState {
  status: "idle" | "error" | "success";
  errorKey?: AuthErrorKey;
  fieldErrors?: Record<string, ValidationKey>;
  /** Echoed back so the form keeps what the user typed. Passwords are never echoed. */
  email?: string;
}

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

const CONFIRM_EMAIL_REDIRECT = `/auth/confirm?next=${encodeURIComponent(ONBOARDING_PATH)}`;
const RESET_PASSWORD_REDIRECT = `/auth/confirm?next=${encodeURIComponent("/reset-password")}`;

export async function signIn(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = text(formData, "email");
  const parsed = signInSchema.safeParse({
    email,
    password: text(formData, "password"),
  });
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrors(parsed.error), email };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      status: "error",
      errorKey: authErrorKey(error),
      email: parsed.data.email,
    };
  }

  await syncLocaleAfterSignIn(supabase, data.user.id);
  redirect(safeNextPath(text(formData, "next")));
}

export async function signUp(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = text(formData, "email");
  const parsed = signUpSchema.safeParse({
    email,
    password: text(formData, "password"),
  });
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrors(parsed.error), email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    ...parsed.data,
    options: {
      emailRedirectTo: siteUrl(CONFIRM_EMAIL_REDIRECT),
      // Used for the confirmation email's language and as the initial preference.
      data: { locale: await getLocale() },
    },
  });

  // Never reveal whether an address already has an account: an existing address
  // gets exactly the same "check your email" answer as a new one.
  if (error && !isExistingAccountError(error)) {
    return {
      status: "error",
      errorKey: authErrorKey(error),
      email: parsed.data.email,
    };
  }
  return { status: "success", email: parsed.data.email };
}

function isExistingAccountError(error: { code?: string }) {
  return error.code === "user_already_exists" || error.code === "email_exists";
}

export async function resendConfirmation(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: text(formData, "email"),
  });
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: siteUrl(CONFIRM_EMAIL_REDIRECT) },
  });
  if (error && authErrorKey(error) === "rateLimited") {
    return {
      status: "error",
      errorKey: "rateLimited",
      email: parsed.data.email,
    };
  }
  return { status: "success", email: parsed.data.email };
}

export async function requestPasswordReset(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = text(formData, "email");
  const parsed = forgotPasswordSchema.safeParse({ email });
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrors(parsed.error), email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: siteUrl(RESET_PASSWORD_REDIRECT),
    },
  );
  // Same answer whether or not the account exists (no account enumeration).
  if (error && authErrorKey(error) === "rateLimited") {
    return {
      status: "error",
      errorKey: "rateLimited",
      email: parsed.data.email,
    };
  }
  return { status: "success", email: parsed.data.email };
}

/**
 * Completes an email link (sign-up confirmation or password recovery). The link
 * opens a page with a button that calls this action, so email security scanners
 * that pre-open links cannot use up the one-time token.
 */
export async function verifyEmailLink(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const tokenHash = text(formData, "token_hash");
  const type = text(formData, "type");
  if (!tokenHash || (type !== "email" && type !== "recovery")) {
    return { status: "error", errorKey: "linkInvalid" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type,
  });
  if (error || !data.user) {
    return { status: "error", errorKey: "linkInvalid" };
  }

  await syncLocaleAfterSignIn(supabase, data.user.id);
  const fallback = type === "recovery" ? "/reset-password" : ONBOARDING_PATH;
  redirect(safeNextPath(text(formData, "next"), fallback));
}

/**
 * Sets the new password, then proves the sign-out happened. A database trigger
 * deletes every session of the account in the same transaction as the password
 * change (all devices, including this one), and RLS rejects tokens of deleted
 * sessions. We confirm that by checking that this request's own token can no
 * longer read the profile, so we never report a global sign-out that did not happen.
 */
async function changePasswordAndSignOutEverywhere(
  newPassword: string,
): Promise<AuthFormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    return { status: "error", errorKey: authErrorKey(error) };
  }

  const { data: stillVisible, error: checkError } = await supabase
    .from("profiles")
    .select("id");
  if (checkError || (stillVisible ?? []).length > 0) {
    return { status: "error", errorKey: "revocationUnconfirmed" };
  }

  await clearSessionCookies();
  redirect(`${SIGN_IN_PATH}?reason=password-changed`);
}

/** Password reset from the recovery email (the link signed the user in). */
export async function updatePassword(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!(await getCurrentUser())) {
    return { status: "error", errorKey: "linkInvalid" };
  }
  await requireActiveUser();

  const parsed = resetPasswordSchema.safeParse({
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrors(parsed.error) };
  }

  return changePasswordAndSignOutEverywhere(parsed.data.password);
}

/** Password change from settings; requires the current password. */
export async function changePassword(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const user = await requireActiveUser();

  const parsed = changePasswordSchema.safeParse({
    currentPassword: text(formData, "currentPassword"),
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrors(parsed.error) };
  }
  if (parsed.data.currentPassword === parsed.data.password) {
    return { status: "error", errorKey: "samePassword" };
  }

  // Brute-force protection: at most 5 failed attempts per account in 15 minutes
  // (the check runs from our server, so Auth's per-IP limits cannot tell users apart).
  const supabase = await createClient();
  const { data: allowed, error: limitError } = await supabase.rpc(
    "can_attempt_password_change",
  );
  if (limitError) return { status: "error", errorKey: "unexpected" };
  if (!allowed) return { status: "error", errorKey: "rateLimited" };

  // Supabase Auth does not check a current password on update, so verify it here
  // with an isolated client (no cookies). Its temporary session is ended right away.
  // The password is never logged or returned.
  const verifier = createIsolatedClient();
  const { error: verifyError } = await verifier.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword,
  });
  if (verifyError) {
    const key = authErrorKey(verifyError);
    if (key === "invalidCredentials") {
      await supabase.rpc("record_failed_password_change");
    }
    return {
      status: "error",
      errorKey: key === "invalidCredentials" ? "currentPasswordIncorrect" : key,
    };
  }
  await verifier.auth.signOut({ scope: "local" });

  return changePasswordAndSignOutEverywhere(parsed.data.password);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  // A pending invitation belongs to whoever opened the link: forget it on a shared
  // device. The language cookie is kept, so the sign-in page stays in the user's language.
  await clearInviteCookie();
  redirect(SIGN_IN_PATH);
}

export async function signInWithGoogle(formData: FormData): Promise<void> {
  const next = safeNextPath(text(formData, "next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: siteUrl(`/auth/callback?next=${encodeURIComponent(next)}`),
    },
  });
  if (error || !data.url) {
    redirect(`${SIGN_IN_PATH}?error=oauth`);
  }
  redirect(data.url);
}

/**
 * Called by the "session ended" sign-in page: removes this browser's cookies only
 * if its session really was revoked, so a crafted link cannot sign anyone out.
 */
export async function clearStaleSession(): Promise<void> {
  if (await isSessionRevoked()) await clearSessionCookies();
}
