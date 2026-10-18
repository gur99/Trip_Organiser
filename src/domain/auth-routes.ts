/**
 * Route rules for authentication. Pure functions, shared by the proxy, server
 * actions and route handlers.
 */

export const SIGN_IN_PATH = "/sign-in";
export const HOME_PATH = "/";
export const ONBOARDING_PATH = "/onboarding";
/** Sign-in page shown when a session was revoked (e.g. password changed elsewhere). */
export const SESSION_ENDED_PATH = "/sign-in?reason=session-ended";

/** Pages only for signed-out visitors; signed-in users are sent home. */
const GUEST_ONLY_PATHS = ["/sign-in", "/sign-up", "/forgot-password"];

/**
 * Pages reachable with or without a session (they handle both cases themselves).
 * Invitation links must stay public: redirecting one to sign-in would copy its
 * token into the `next` parameter.
 */
const PUBLIC_PATHS = ["/auth", "/reset-password", "/invite"];

function matches(pathname: string, base: string) {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function isGuestOnlyPath(pathname: string): boolean {
  return GUEST_ONLY_PATHS.some((base) => matches(pathname, base));
}

/**
 * Guest-only pages normally send signed-in users home. The "session ended" sign-in
 * page must stay reachable: a revoked session still carries a validly signed token.
 */
export function redirectsSignedInUsers(
  pathname: string,
  search: string,
): boolean {
  if (
    pathname === SIGN_IN_PATH &&
    new URLSearchParams(search).get("reason") === "session-ended"
  ) {
    return false;
  }
  return isGuestOnlyPath(pathname);
}

export function isProtectedPath(pathname: string): boolean {
  return (
    !isGuestOnlyPath(pathname) &&
    !PUBLIC_PATHS.some((base) => matches(pathname, base))
  );
}

/**
 * Returns a same-origin path to continue to after signing in, or the fallback.
 * Rejects anything that could leave the site: absolute URLs, protocol-relative
 * URLs (`//evil.com`), backslash tricks (`/\evil.com`), control characters, and
 * paths back into the auth pages themselves.
 */
export function safeNextPath(
  next: string | null | undefined,
  fallback: string = HOME_PATH,
): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 512) {
    return fallback;
  }
  if (
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.startsWith("/\\")
  ) {
    return fallback;
  }
  if (/[\u0000-\u001f\u007f\\]/.test(next)) {
    return fallback;
  }

  // Resolve against a dummy origin and make sure we stay on it.
  let url: URL;
  try {
    url = new URL(next, "http://trip-organizer.invalid");
  } catch {
    return fallback;
  }
  if (url.origin !== "http://trip-organizer.invalid") {
    return fallback;
  }
  if (isGuestOnlyPath(url.pathname) || matches(url.pathname, "/auth")) {
    return fallback;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Builds the sign-in URL that returns the user to where they were going. */
export function signInPathFor(pathWithSearch: string): string {
  const next = safeNextPath(pathWithSearch, "");
  return next && next !== HOME_PATH
    ? `${SIGN_IN_PATH}?next=${encodeURIComponent(next)}`
    : SIGN_IN_PATH;
}
