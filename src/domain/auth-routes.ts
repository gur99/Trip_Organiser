/**
 * Route rules for authentication. Pure functions, shared by the proxy, server
 * actions and route handlers.
 */

export const SIGN_IN_PATH = "/sign-in";
export const HOME_PATH = "/";
export const ONBOARDING_PATH = "/onboarding";
/** Clears the cookies of a revoked session, then shows the sign-in page. */
export const SESSION_ENDED_PATH = "/auth/session-ended";

/** Pages only for signed-out visitors; signed-in users are sent home. */
const GUEST_ONLY_PATHS = ["/sign-in", "/sign-up", "/forgot-password"];

/** Pages reachable with or without a session (they handle both cases themselves). */
const PUBLIC_PATHS = ["/auth", "/reset-password"];

function matches(pathname: string, base: string) {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function isGuestOnlyPath(pathname: string): boolean {
  return GUEST_ONLY_PATHS.some((base) => matches(pathname, base));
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
