/** Translation keys under `auth.errors`. */
export type AuthErrorKey =
  | "invalidCredentials"
  | "emailNotConfirmed"
  | "weakPassword"
  | "samePassword"
  | "rateLimited"
  | "linkInvalid"
  | "reauthenticationNeeded"
  | "oauthFailed"
  | "currentPasswordIncorrect"
  | "revocationUnconfirmed"
  | "unexpected";

const BY_CODE: Record<string, AuthErrorKey> = {
  invalid_credentials: "invalidCredentials",
  email_not_confirmed: "emailNotConfirmed",
  weak_password: "weakPassword",
  same_password: "samePassword",
  over_request_rate_limit: "rateLimited",
  over_email_send_rate_limit: "rateLimited",
  otp_expired: "linkInvalid",
  flow_state_expired: "linkInvalid",
  flow_state_not_found: "linkInvalid",
  bad_code_verifier: "linkInvalid",
  reauthentication_needed: "reauthenticationNeeded",
  session_not_found: "linkInvalid",
};

/**
 * Maps a Supabase Auth error to a localized message key. Raw server messages are
 * never shown to users. Unknown errors become a generic message.
 */
export function authErrorKey(
  error: { code?: string; status?: number } | null | undefined,
): AuthErrorKey {
  if (!error) return "unexpected";
  if (error.code && error.code in BY_CODE) return BY_CODE[error.code];
  if (error.status === 429) return "rateLimited";
  return "unexpected";
}
