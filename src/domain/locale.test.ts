import { describe, expect, it } from "vitest";

import {
  DEFAULT_LOCALE,
  getDirection,
  isLocale,
  LOCALE_NAMES,
  resolveLocale,
  SUPPORTED_LOCALES,
} from "./locale";

describe("isLocale", () => {
  it("accepts supported locales", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("he")).toBe(true);
  });

  it.each([undefined, null, "", "fr", "EN", "he-IL", 42, {}])(
    "rejects %j",
    (value) => {
      expect(isLocale(value)).toBe(false);
    },
  );
});

describe("getDirection", () => {
  it("maps English to LTR and Hebrew to RTL", () => {
    expect(getDirection("en")).toBe("ltr");
    expect(getDirection("he")).toBe("rtl");
  });
});

describe("resolveLocale", () => {
  it("defaults to English when nothing was chosen", () => {
    expect(DEFAULT_LOCALE).toBe("en");
    expect(resolveLocale()).toBe("en");
    expect(resolveLocale({ profileLocale: null, cookieLocale: null })).toBe(
      "en",
    );
  });

  it("uses the cookie when there is no profile preference", () => {
    expect(resolveLocale({ cookieLocale: "he" })).toBe("he");
  });

  it("prefers the saved profile language over the cookie", () => {
    expect(resolveLocale({ profileLocale: "en", cookieLocale: "he" })).toBe(
      "en",
    );
    expect(resolveLocale({ profileLocale: "he", cookieLocale: "en" })).toBe(
      "he",
    );
  });

  it("ignores invalid values and falls back in order", () => {
    expect(resolveLocale({ profileLocale: "fr", cookieLocale: "he" })).toBe(
      "he",
    );
    expect(resolveLocale({ profileLocale: "xx", cookieLocale: "he-IL" })).toBe(
      "en",
    );
  });
});

describe("LOCALE_NAMES", () => {
  it("has a native name for every supported locale", () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(LOCALE_NAMES[locale]).toBeTruthy();
    }
  });
});
