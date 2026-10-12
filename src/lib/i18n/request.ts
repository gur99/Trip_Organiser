import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { LOCALE_COOKIE, resolveLocale } from "@/domain/locale";

// Resolves the interface language for each request. There is no locale in the
// URL: the same link works for every user, whatever their language.
// From M1 the signed-in user's saved profile preference is passed in as well.
export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const locale = resolveLocale({
    cookieLocale: cookieStore.get(LOCALE_COOKIE)?.value,
  });

  return {
    locale,
    messages: (await import(`../../../messages/${locale}.json`)).default,
  };
});
