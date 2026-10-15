/**
 * Invitation link rules shared by the link route, the /invite page, server actions
 * and tests. Pure: no framework imports.
 */

/** The clean page an invitation link redirects to (no token in its URL). */
export const INVITE_PATH = "/invite";

/** A link token: 256 random bits, base64url without padding (made by create_invite). */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}

/**
 * How long this browser remembers an opened link while its visitor signs in or
 * creates an account (D42). Independent of the link itself: every accept re-checks
 * the link's expiry and revocation in the database.
 */
export const INVITE_COOKIE_MAX_AGE_SECONDS = 24 * 60 * 60;

/** The shareable path for a token (the origin comes from SITE_URL). */
export function invitePath(token: string): string {
  return `${INVITE_PATH}/${token}`;
}
