import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { setLocaleCookie, signIn } from "./support/auth";
import { solidPng } from "./support/png";
import { isoDay, seedCover, seedTrip } from "./support/trips";
import { createUser } from "./support/users";

// Design Refresh (M2b): presentation behavior that the earlier specs don't cover.

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const PHOTO = solidPng(800, 450);
const unique = (name: string) => `${name} ${randomUUID().slice(0, 6)}`;

async function axe(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(results.violations, label).toEqual([]);
}

async function box(locator: Locator) {
  const result = await locator.boundingBox();
  if (!result) throw new Error("element is not visible");
  return result;
}

const TEXT = {
  en: {
    password: "Password",
    showPassword: "Show password",
    // Seeded dates are UTC calendar days; a run that crosses UTC midnight between
    // seeding and rendering sees the next day, so both values are accepted.
    startsIn12: /^Starts in (12|11) days$/,
    dayOf: /^Day (3|4) of 7$/,
    active: "Active",
    showAll: "Show all past trips (7)",
    showFewer: "Show fewer past trips",
  },
  he: {
    password: "סיסמה",
    showPassword: "הצגת הסיסמה",
    startsIn12: /^מתחיל בעוד (12|11) ימים$/,
    dayOf: /^יום (3|4) מתוך 7$/,
    active: "פעיל",
    showAll: "הצגת כל הטיולים הקודמים (7)",
    showFewer: "הצגת פחות טיולים קודמים",
  },
} as const;

for (const locale of ["en", "he"] as const) {
  const t = TEXT[locale];

  test.describe(`design refresh (${locale})`, () => {
    test("the password toggle shows and hides the password and keeps the value", async ({
      page,
    }) => {
      await setLocaleCookie(page, locale);
      await page.goto("/sign-in");
      // The toggle's name never competes with the field's label.
      const field = page.getByLabel(t.password, { exact: true });
      const toggle = page.getByRole("button", { name: t.showPassword });

      await field.fill("Secret-value-1!");
      await expect(field).toHaveAttribute("type", "password");
      await expect(toggle).toHaveAttribute("aria-pressed", "false");

      await toggle.click();
      await expect(field).toHaveAttribute("type", "text");
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await expect(field).toHaveValue("Secret-value-1!");
      await expect(field).toHaveAttribute("name", "password");
      await expect(field).toHaveAttribute("autocomplete", "current-password");

      // Works from the keyboard, too.
      await toggle.focus();
      await page.keyboard.press("Space");
      await expect(field).toHaveAttribute("type", "password");
      await expect(field).toHaveValue("Secret-value-1!");
    });

    test("the dashboard features the Active trip, keeps it in its group and shows a countdown", async ({
      page,
    }) => {
      const user = await createUser({ prefix: "hero", locale });
      const active = unique("Active hike");
      const upcoming = unique("Lake weekend");
      await seedTrip(user.id, {
        name: active,
        startDate: isoDay(-2),
        endDate: isoDay(4),
        tripType: "hiking",
      });
      const upcomingId = await seedTrip(user.id, {
        name: upcoming,
        startDate: isoDay(12),
        endDate: isoDay(14),
        tripType: "camping",
      });
      await seedCover(upcomingId, PHOTO);
      await signIn(page, user);

      const hero = page.getByTestId("next-trip-hero");
      await expect(hero.getByRole("heading", { level: 2 })).toHaveText(active);
      await expect(hero.getByTestId("trip-countdown")).toHaveText(t.dayOf);
      await expect(hero).toContainText(t.active);
      await expect(hero.getByRole("link")).toHaveAttribute(
        "href",
        /\/trips\/[0-9a-f-]{36}$/,
      );
      // The featured trip also stays in its regular group.
      await expect(page.getByTestId("trips-active")).toContainText(active);

      // The greeting uses the display name, quietly above the title.
      await expect(page.getByTestId("greeting")).toContainText(
        user.displayName,
      );

      // A trip without a cover gets its type's branded fallback, never a gray box…
      const activeCard = page
        .getByTestId("trip-card")
        .filter({ hasText: active });
      await expect(
        activeCard.locator('[data-testid="cover-fallback"]'),
      ).toHaveAttribute("data-type", "hiking");
      await expect(activeCard.locator("img")).toHaveCount(0);
      // …and a trip with one offers both stored sizes to the browser.
      const photo = page
        .getByTestId("trip-card")
        .filter({ hasText: upcoming })
        .locator("img");
      await expect(photo).toHaveAttribute("srcset", /400w, .+ 1600w$/);
      await expect(photo).toHaveAttribute("alt", "");

      await axe(page, "dashboard with hero");
    });

    test("without an Active trip, the soonest Upcoming trip is featured", async ({
      page,
    }) => {
      const user = await createUser({ prefix: "hero-upcoming", locale });
      const soon = unique("Soon");
      await seedTrip(user.id, {
        name: unique("Later"),
        startDate: isoDay(40),
        endDate: isoDay(42),
      });
      await seedTrip(user.id, {
        name: soon,
        startDate: isoDay(12),
        endDate: isoDay(13),
      });
      await seedTrip(user.id, {
        name: unique("Done"),
        startDate: isoDay(-20),
        endDate: isoDay(-18),
      });
      await signIn(page, user);

      const hero = page.getByTestId("next-trip-hero");
      await expect(hero.getByRole("heading", { level: 2 })).toHaveText(soon);
      await expect(hero.getByTestId("trip-countdown")).toHaveText(t.startsIn12);
      // No cover and no type: the neutral branded fallback.
      await expect(
        hero.locator('[data-testid="cover-fallback"]'),
      ).toHaveAttribute("data-type", "none");
    });

    test("past trips show six, then a Show all button", async ({ page }) => {
      const user = await createUser({ prefix: "past", locale });
      for (let index = 1; index <= 7; index++) {
        await seedTrip(user.id, {
          name: unique(`Past ${index}`),
          startDate: isoDay(-30 * index - 2),
          endDate: isoDay(-30 * index),
        });
      }
      await signIn(page, user);

      // Only Past trips: nothing is featured.
      await expect(page.getByTestId("next-trip-hero")).toHaveCount(0);
      const past = page.getByTestId("trips-past");
      await expect(past.getByTestId("trip-card")).toHaveCount(6);

      const button = page.getByRole("button", { name: t.showAll });
      await expect(button).toHaveAttribute("aria-expanded", "false");
      await button.click();
      await expect(past.getByTestId("trip-card")).toHaveCount(7);
      const fewer = page.getByRole("button", { name: t.showFewer });
      await expect(fewer).toHaveAttribute("aria-expanded", "true");
      await expect(fewer).toBeFocused();
      await axe(page, "expanded past trips");

      await fewer.click();
      await expect(past.getByTestId("trip-card")).toHaveCount(6);
    });

    test("cards and the hero mirror in RTL", async ({ page }) => {
      const user = await createUser({ prefix: "mirror", locale });
      const name = unique("Mirror");
      await seedTrip(user.id, {
        name,
        startDate: isoDay(12),
        endDate: isoDay(14),
      });
      await signIn(page, user);

      const card = page.getByTestId("trip-card").first();
      const cardBox = await box(card);
      const pillBox = await box(card.locator('[data-slot="status-pill"]'));
      const chipBox = await box(page.getByTestId("trip-countdown"));
      const heroBox = await box(page.getByTestId("next-trip-hero"));
      // The status pill and the countdown chip hug the start edge: left in
      // English, right in Hebrew (within their 12–24 px inset).
      const startGap = (
        inner: { x: number; width: number },
        outer: { x: number; width: number },
      ) =>
        locale === "en"
          ? inner.x - outer.x
          : outer.x + outer.width - (inner.x + inner.width);
      for (const [inner, outer] of [
        [pillBox, cardBox],
        [chipBox, heroBox],
      ] as const) {
        expect(startGap(inner, outer)).toBeGreaterThanOrEqual(0);
        expect(startGap(inner, outer)).toBeLessThanOrEqual(32);
      }
    });
  });
}

test.describe("design refresh: layout", () => {
  test("the delete confirmation is a bottom sheet on phones and centered on larger screens", async ({
    page,
    isMobile,
  }) => {
    const user = await createUser({ prefix: "sheet" });
    const tripId = await seedTrip(user.id, { name: unique("Sheet") });
    await signIn(page, user);
    await page.goto(`/trips/${tripId}/settings`);
    await page.getByRole("button", { name: "Delete trip" }).click();

    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    // Measure after the entry animation has finished.
    await dialog.evaluate((element) =>
      Promise.all(
        element.getAnimations().map((animation) => animation.finished),
      ),
    );
    const viewport = page.viewportSize()!;
    const dialogBox = await box(dialog);
    const near = (actual: number, expected: number) =>
      expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);

    if (isMobile) {
      near(dialogBox.x, 0);
      near(dialogBox.width, viewport.width);
      near(dialogBox.y + dialogBox.height, viewport.height);
    } else {
      near(dialogBox.x + dialogBox.width / 2, viewport.width / 2);
      expect(dialogBox.y).toBeGreaterThan(0);
      expect(dialogBox.y + dialogBox.height).toBeLessThan(viewport.height);
    }
    // Esc still closes it (Radix focus handling is unchanged).
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("touch targets on phones are at least 44 px", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "Touch targets are checked on the phone project");
    await page.goto("/sign-in");
    for (const target of [
      page.getByRole("button", { name: "English" }),
      page.getByRole("button", { name: "עברית" }),
      page.getByRole("link", { name: "Sign in" }),
      page.getByRole("link", { name: "Create account" }),
      page.getByRole("button", { name: "Show password" }),
    ]) {
      const { width, height } = await box(target);
      expect(height).toBeGreaterThanOrEqual(44);
      expect(width).toBeGreaterThanOrEqual(44);
    }

    const user = await createUser({ prefix: "targets" });
    await signIn(page, user);
    for (const target of [
      page.getByRole("link", {
        name: `Account settings for ${user.displayName}`,
      }),
      page.getByTestId("nav-bottom").getByRole("link", { name: "My trips" }),
      page.getByTestId("nav-bottom").getByRole("link", { name: "Settings" }),
    ]) {
      const { width, height } = await box(target);
      expect(height).toBeGreaterThanOrEqual(44);
      expect(width).toBeGreaterThanOrEqual(44);
    }
  });

  test("auth screens show a full-screen photo behind a frosted card that stays readable", async ({
    page,
  }) => {
    const check = async (label: string) => {
      const viewport = page.viewportSize()!;
      // The photo covers the whole viewport…
      const photo = await box(page.locator("img[alt='']").first());
      expect(photo.width, label).toBeGreaterThanOrEqual(viewport.width - 1);
      expect(photo.height, label).toBeGreaterThanOrEqual(viewport.height - 1);
      // …and the card is at least 90 % opaque white (the contrast budget relies on it).
      const alpha = await page
        .locator('section[aria-labelledby="auth-title"]')
        .evaluate((element) => {
          const probe = document.createElement("canvas").getContext("2d")!;
          probe.fillStyle = getComputedStyle(element).backgroundColor;
          probe.fillRect(0, 0, 1, 1);
          return probe.getImageData(0, 0, 1, 1).data[3] / 255;
        });
      expect(alpha, label).toBeGreaterThanOrEqual(0.89);
    };

    for (const path of ["/sign-in", "/sign-up", "/forgot-password"]) {
      await page.goto(path);
      await check(path);
    }
    const user = await createUser({
      prefix: "frosted-onboarding",
      onboarded: false,
    });
    await signIn(page, user);
    await expect(page).toHaveURL(/\/onboarding$/);
    await check("/onboarding");
  });

  test("auth screens stay usable on a small phone with the keyboard open", async ({
    page,
  }) => {
    // 320 × 480 approximates a small phone whose on-screen keyboard covers the
    // lower half: every field and button must scroll into view, uncovered.
    await page.setViewportSize({ width: 320, height: 480 });
    const reachable = async (label: string) => {
      const controls = page.locator(
        'main input:not([type="hidden"]):not([tabindex="-1"]), main button, main a',
      );
      const count = await controls.count();
      expect(count, label).toBeGreaterThan(0);
      for (let index = 0; index < count; index++) {
        const control = controls.nth(index);
        await control.scrollIntoViewIfNeeded();
        await expect(control, label).toBeInViewport();
        // Nothing (a sticky bar, the photo layer) sits on top of it.
        const onTop = await control.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const hit = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          );
          return !!hit && (element === hit || element.contains(hit));
        });
        expect(onTop, `${label} control ${index}`).toBe(true);
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
        label,
      ).toBeLessThanOrEqual(0);
    };

    for (const path of ["/sign-in", "/sign-up", "/forgot-password"]) {
      await page.goto(path);
      await reachable(path);
    }
    const user = await createUser({
      prefix: "small-onboarding",
      onboarded: false,
    });
    await signIn(page, user);
    await expect(page).toHaveURL(/\/onboarding$/);
    await reachable("/onboarding");
  });

  test("the sign-in | create-account switch marks the current page", async ({
    page,
  }) => {
    await page.goto("/sign-in");
    const nav = page.getByRole("navigation", {
      name: "Sign in or create an account",
    });
    await expect(nav.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await nav.getByRole("link", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/sign-up$/);
    await expect(
      nav.getByRole("link", { name: "Create account" }),
    ).toHaveAttribute("aria-current", "page");
  });

  // Phones are covered at 375 px by the mobile project; here the desktop project
  // also walks the tablet and desktop widths.
  for (const locale of ["en", "he"] as const) {
    test(`no page scrolls horizontally at 375, 768, 1024 and 1440 px (${locale})`, async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "The width sweep runs on the desktop project");
      // 9 pages × 4 widths.
      test.setTimeout(120_000);
      const widths = [375, 768, 1024, 1440];
      const overflow = () =>
        page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
      const sweep = async (path: string) => {
        for (const width of widths) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto(path);
          expect(await overflow(), `${path} at ${width}px`).toBeLessThanOrEqual(
            0,
          );
        }
      };

      await setLocaleCookie(page, locale);
      for (const path of ["/sign-in", "/sign-up", "/forgot-password"]) {
        await sweep(path);
      }

      const user = await createUser({
        prefix: "widths",
        locale,
        // A long name must not push the header or greeting off screen.
        displayName: "Maximiliana Alexandrovna Konstantinopolskaya",
      });
      // Long, unbroken user content must not widen the page either.
      const tripId = await seedTrip(user.id, {
        name: "Supercalifragilisticexpialidocious-expedition-to-the-mountains",
        destination:
          "Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch",
        startDate: isoDay(5),
        endDate: isoDay(9),
        tripType: "road_trip",
      });
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, user);
      for (const path of [
        "/",
        "/settings",
        "/trips/new",
        `/trips/${tripId}`,
        `/trips/${tripId}/equipment`,
        `/trips/${tripId}/settings`,
      ]) {
        await sweep(path);
      }
    });
  }

  test("onboarding has no horizontal scroll on a phone", async ({ page }) => {
    const user = await createUser({
      prefix: "onboarding-width",
      onboarded: false,
    });
    await signIn(page, user);
    await expect(page).toHaveURL(/\/onboarding$/);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
});
