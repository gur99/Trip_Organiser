import "server-only";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  INVITE_COOKIE_MAX_AGE_SECONDS,
  INVITE_PATH,
  isInviteToken,
} from "@/domain/invite";

const SECURE = process.env.NODE_ENV === "production";

/**
 * The opened link's token, kept only in this httpOnly cookie (never in a URL, page,
 * client storage or log). The __Host- prefix (production, HTTPS) pins it to this
 * exact origin and path.
 */
export const INVITE_COOKIE = SECURE ? "__Host-invite" : "invite";

export const inviteCookieOptions = {
  path: "/",
  maxAge: INVITE_COOKIE_MAX_AGE_SECONDS,
  httpOnly: true,
  sameSite: "lax",
  secure: SECURE,
} as const;

/**
 * Removing the cookie must repeat its attributes: browsers ignore a __Host- cookie
 * that is not Secure with Path=/, deletion included.
 */
const expiredCookieOptions = { ...inviteCookieOptions, maxAge: 0 } as const;

/**
 * Response for GET /invite/<token>: moves the token into the cookie and sends the
 * browser to the clean /invite page. A 303 replaces the token URL in the history;
 * no-referrer and no-store keep it out of Referer headers and caches. Malformed
 * tokens set nothing, so /invite shows the generic error. No database work happens
 * here: the link is checked only when a signed-in user chooses to join.
 */
export function inviteLinkResponse(token: string): NextResponse {
  const response = new NextResponse(null, {
    status: 303,
    // Relative: stays on the origin (and host) the link was opened on.
    headers: {
      Location: INVITE_PATH,
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store, private",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
  if (isInviteToken(token)) {
    response.cookies.set(INVITE_COOKIE, token, inviteCookieOptions);
  } else {
    response.cookies.set(INVITE_COOKIE, "", expiredCookieOptions);
  }
  return response;
}

/** The pending invitation's token in this browser, if it is well formed. */
export async function readInviteCookie(): Promise<string | null> {
  const value = (await cookies()).get(INVITE_COOKIE)?.value;
  return isInviteToken(value) ? value : null;
}

export async function clearInviteCookie() {
  (await cookies()).set(INVITE_COOKIE, "", expiredCookieOptions);
}
