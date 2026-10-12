/**
 * Interface-language rules. Pure TypeScript with no framework imports, so it can
 * be shared with any future client.
 *
 * Rules (product decisions):
 * - English is the default and fallback language.
 * - The browser/device language is never used for detection.
 * - An explicitly chosen language (saved profile preference, then the
 *   locale cookie) always wins.
 */

export const SUPPORTED_LOCALES = ["en", "he"] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export type Direction = "ltr" | "rtl";

export const DEFAULT_LOCALE: Locale = "en";

/** Name of the cookie that remembers an explicit language choice. */
export const LOCALE_COOKIE = "NEXT_LOCALE";

/** Each language is labelled in its own language, regardless of the current UI language. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  he: "עברית",
};

const DIRECTIONS: Record<Locale, Direction> = {
  en: "ltr",
  he: "rtl",
};

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

export function getDirection(locale: Locale): Direction {
  return DIRECTIONS[locale];
}

export interface LocaleSources {
  /** Language saved in the signed-in user's profile (null when never chosen). */
  profileLocale?: string | null;
  /** Language stored in the locale cookie (an explicit choice made before or after sign-in). */
  cookieLocale?: string | null;
}

/**
 * Resolves the interface language in priority order:
 * profile preference → cookie → English. Invalid values are ignored.
 */
export function resolveLocale({
  profileLocale,
  cookieLocale,
}: LocaleSources = {}): Locale {
  if (isLocale(profileLocale)) return profileLocale;
  if (isLocale(cookieLocale)) return cookieLocale;
  return DEFAULT_LOCALE;
}
