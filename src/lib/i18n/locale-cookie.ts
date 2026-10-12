import "server-only";

import { cookies } from "next/headers";

import { type Locale, LOCALE_COOKIE } from "@/domain/locale";

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

/** Remembers the language on this device (also used before sign-in and after sign-out). */
export async function writeLocaleCookie(locale: Locale) {
  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: ONE_YEAR_IN_SECONDS,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function readLocaleCookie(): Promise<string | undefined> {
  return (await cookies()).get(LOCALE_COOKIE)?.value;
}
