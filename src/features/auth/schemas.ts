import { z } from "zod";

/**
 * Form validation shared by the client (UX) and server actions (authoritative).
 * Error messages are translation keys under `auth.validation`.
 */
const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "emailInvalid" }));

// Supabase Auth (bcrypt) uses at most 72 bytes of a password.
const newPassword = z
  .string()
  .min(8, { error: "passwordTooShort" })
  .max(72, { error: "passwordTooLong" });

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, { error: "displayNameRequired" })
  .max(80, { error: "displayNameTooLong" });

export const signInSchema = z.object({
  email,
  password: z.string().min(1, { error: "passwordRequired" }),
});

export const signUpSchema = z.object({ email, password: newPassword });

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({ password: newPassword, confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, {
    error: "passwordsDontMatch",
    path: ["confirmPassword"],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { error: "passwordRequired" }),
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    error: "passwordsDontMatch",
    path: ["confirmPassword"],
  });

export type ValidationKey =
  | "emailInvalid"
  | "passwordRequired"
  | "passwordTooShort"
  | "passwordTooLong"
  | "passwordsDontMatch"
  | "displayNameRequired"
  | "displayNameTooLong";

/** First error message (a translation key) for each invalid field. */
export function fieldErrors<Key extends string = ValidationKey>(
  error: z.ZodError,
): Record<string, Key> {
  const result: Record<string, Key> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    result[field] ??= issue.message as Key;
  }
  return result;
}
