import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { LOCALE_COOKIE, resolveLocale } from "@/domain/locale";
import { getCurrentProfile } from "@/lib/auth/session";

// Resolves the interface language for each request: the signed-in user's saved
// preference first (so it follows them across devices), then the cookie, then English.
// There is no locale in the URL: the same link works for every user.
export default getRequestConfig(async () => {
  const [cookieStore, profile] = await Promise.all([
    cookies(),
    getCurrentProfile(),
  ]);
  const locale = resolveLocale({
    profileLocale: profile?.preferredLocale,
    cookieLocale: cookieStore.get(LOCALE_COOKIE)?.value,
  });

  return {
    locale,
    messages: (await import(`../../../messages/${locale}.json`)).default,
  };
});
