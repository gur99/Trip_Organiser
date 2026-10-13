import type { NextRequest } from "next/server";

import {
  HOME_PATH,
  isProtectedPath,
  redirectsSignedInUsers,
  signInPathFor,
} from "@/domain/auth-routes";
import { redirectWithCookies, updateSession } from "@/lib/supabase/proxy";

/**
 * Runs before every page request: refreshes the Supabase session and performs
 * optimistic redirects. Pages and the database re-check authorization themselves;
 * this layer only improves the experience.
 */
export async function proxy(request: NextRequest) {
  const { response, isSignedIn } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  if (!isSignedIn && isProtectedPath(pathname)) {
    return redirectWithCookies(
      request,
      response,
      signInPathFor(`${pathname}${search}`),
    );
  }
  if (isSignedIn && redirectsSignedInUsers(pathname, search)) {
    return redirectWithCookies(request, response, HOME_PATH);
  }
  return response;
}

export const config = {
  matcher: [
    // Everything except static assets and image optimization.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
