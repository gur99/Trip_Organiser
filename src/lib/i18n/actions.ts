"use server";

import { cookies } from "next/headers";

import { isLocale, LOCALE_COOKIE } from "@/domain/locale";

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

/**
 * Saves an explicit language choice. Setting a cookie in a Server Action
 * re-renders the current route, so `<html lang dir>` and every message update
 * together, with no client-side flash.
 */
export async function setLocale(locale: unknown): Promise<void> {
  if (!isLocale(locale)) {
    throw new Error("Unsupported locale");
  }

  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: ONE_YEAR_IN_SECONDS,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}
