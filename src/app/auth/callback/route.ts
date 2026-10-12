import { type NextRequest, NextResponse } from "next/server";

import { safeNextPath, SIGN_IN_PATH } from "@/domain/auth-routes";
import { syncLocaleAfterSignIn } from "@/lib/i18n/preference";
import { createClient } from "@/lib/supabase/server";

/**
 * OAuth (Google) return URL. Exchanges the one-time code for a session using the
 * PKCE verifier stored in a cookie when the sign-in started, so a stolen code is
 * useless in another browser.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      await syncLocaleAfterSignIn(supabase, data.user.id);
      return NextResponse.redirect(new URL(next, request.url));
    }
  }
  return NextResponse.redirect(
    new URL(`${SIGN_IN_PATH}?error=oauth`, request.url),
  );
}
