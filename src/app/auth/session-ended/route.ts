import { type NextRequest, NextResponse } from "next/server";

import { HOME_PATH, SIGN_IN_PATH } from "@/domain/auth-routes";
import { clearSessionCookies } from "@/lib/auth/clear-session";
import { isSessionRevoked } from "@/lib/auth/session";

/**
 * Reached when a page finds a revoked session. Clears the dead cookies and asks
 * the user to sign in again. A live session is left alone, so a link to this URL
 * cannot be used to sign someone out.
 */
export async function GET(request: NextRequest) {
  if (!(await isSessionRevoked())) {
    return NextResponse.redirect(new URL(HOME_PATH, request.url));
  }
  await clearSessionCookies();
  return NextResponse.redirect(
    new URL(`${SIGN_IN_PATH}?reason=session-ended`, request.url),
  );
}
