import { randomUUID } from "node:crypto";

import { expect, type Locator, test } from "@playwright/test";

import { signIn } from "./support/auth";
import { solidPng } from "./support/png";
import {
  addMember,
  findTripIdByName,
  getTrip,
  isoDay,
  seedCover,
  seedTrip,
} from "./support/trips";
import { createUser } from "./support/users";

// Design Refresh (M2b) Phase 2: trip form, workspace and trip settings.

const PHOTO = solidPng(800, 450);
const unique = (name: string) => `${name} ${randomUUID().slice(0, 6)}`;

async function box(locator: Locator) {
  const result = await locator.boundingBox();
  if (!result) throw new Error("element is not visible");
  return result;
}

const TEXT = {
  en: {
    name: "Trip name",
    start: "Start date",
    end: "End date",
    create: "Create trip",
    notSpecified: "Not specified",
    hiking: "Hiking",
    custom: "Other (custom)",
    customLabel: "Name of the trip type",
    threeDays: "3 days",
    edit: "Edit trip",
  },
  he: {
    name: "שם הטיול",
    start: "תאריך התחלה",
    end: "תאריך סיום",
    create: "יצירת הטיול",
    notSpecified: "לא צוין",
    hiking: "טיול רגלי",
    custom: "אחר (מותאם אישית)",
    customLabel: "שם סוג הטיול",
    threeDays: "3 ימים",
    edit: "עריכת הטיול",
  },
} as const;

for (const locale of ["en", "he"] as const) {
  const t = TEXT[locale];

  test.describe(`trip form (${locale})`, () => {
    test("type tiles are a keyboard radio group and save the same values as before", async ({
      page,
    }) => {
      const user = await createUser({ prefix: "tiles", locale });
      await signIn(page, user);
      await page.goto("/trips/new");

      const name = unique(locale === "he" ? "טיול אריחים" : "Tiles");
      await page.getByLabel(t.name).fill(name);
      await page.getByLabel(t.start).fill(isoDay(20));
      await page.getByLabel(t.end).fill(isoDay(22));
      // The live length chip (both ends count).
      await expect(page.getByTestId("trip-length-chip")).toHaveText(
        t.threeDays,
      );

      // "Not specified" is first and selected; arrows move the selection.
      const none = page.getByRole("radio", { name: t.notSpecified });
      await expect(none).toBeChecked();
      await none.focus();
      await page.keyboard.press("ArrowDown"); // camping
      await page.keyboard.press("ArrowDown"); // hiking
      await expect(page.getByRole("radio", { name: t.hiking })).toBeChecked();
      await expect(none).not.toBeChecked();

      await page.getByRole("button", { name: t.create }).click();
      await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
      const saved = await getTrip(await findTripIdByName(name));
      expect(saved?.trip_type).toBe("hiking");
      expect(saved?.custom_type_label).toBeNull();
    });

    test("choosing Other asks for a custom label and saves it", async ({
      page,
    }) => {
      const user = await createUser({ prefix: "tiles-custom", locale });
      await signIn(page, user);
      await page.goto("/trips/new");

      const name = unique("Custom");
      await page.getByLabel(t.name).fill(name);
      await page.getByLabel(t.start).fill(isoDay(20));
      await page.getByLabel(t.end).fill(isoDay(21));
      await expect(page.getByLabel(t.customLabel)).toHaveCount(0);
      await page.getByRole("radio", { name: t.custom }).check();
      await page.getByLabel(t.customLabel).fill("Family reunion");
      await page.getByRole("button", { name: t.create }).click();

      await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
      const saved = await getTrip(await findTripIdByName(name));
      expect(saved?.trip_type).toBe("custom");
      expect(saved?.custom_type_label).toBe("Family reunion");
    });
  });

  test.describe(`trip workspace (${locale})`, () => {
    test("the Overview has the photo hero, stat tiles and an Edit chip for the Owner only", async ({
      page,
    }) => {
      const owner = await createUser({ prefix: "overview", locale });
      const name = unique(locale === "he" ? "סקירה" : "Overview");
      const tripId = await seedTrip(owner.id, {
        name,
        startDate: isoDay(10),
        endDate: isoDay(16),
        tripType: "hiking",
      });
      await seedCover(tripId, PHOTO);
      const editor = await createUser({ prefix: "overview-editor", locale });
      await addMember(tripId, editor.id);
      await signIn(page, owner);

      await page.goto(`/trips/${tripId}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
      await expect(page.locator("header img")).toBeVisible();
      const stats = page.getByTestId("trip-stats");
      await expect(stats).toContainText("7");
      await expect(stats).toContainText("2");
      await expect(stats).toContainText(t.hiking);
      const edit = page.getByRole("link", { name: t.edit });
      await expect(edit).toHaveAttribute("href", `/trips/${tripId}/settings`);

      // Functional sections keep the title but show no photography.
      await page.goto(`/trips/${tripId}/equipment`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
      await expect(page.locator("header img")).toHaveCount(0);

      // Editors see the hero without the Edit chip.
      await page.context().clearCookies();
      await signIn(page, editor);
      await page.goto(`/trips/${tripId}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
      await expect(page.getByRole("link", { name: t.edit })).toHaveCount(0);
    });

    test("on wide screens the details sit in a summary column on the end side", async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "The summary column exists from lg");
      await page.setViewportSize({ width: 1440, height: 900 });
      const user = await createUser({ prefix: "summary", locale });
      const tripId = await seedTrip(user.id, { name: unique("Summary") });
      await signIn(page, user);
      await page.goto(`/trips/${tripId}`);

      const details = await box(
        page.locator('section[aria-labelledby="trip-details"]'),
      );
      const main = await box(
        page.locator('section[aria-labelledby="trip-coming-soon"]'),
      );
      // Same row, details on the end side: right in English, left in Hebrew.
      expect(Math.abs(details.y - main.y)).toBeLessThan(2);
      if (locale === "en") expect(details.x).toBeGreaterThan(main.x);
      else expect(details.x).toBeLessThan(main.x);
      expect(details.width).toBeCloseTo(320, -1);
    });
  });
}

test.describe("trip form on phones", () => {
  test("the main action stays in reach in a sticky bar above the tab bar", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "The sticky action bar is a phone pattern");
    const user = await createUser({ prefix: "sticky" });
    await signIn(page, user);
    await page.goto("/trips/new");

    const create = page.getByRole("button", { name: "Create trip" });
    // Visible without scrolling, although the form is much taller than the screen…
    await expect(create).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    // …and never under the bottom tab bar.
    const createBox = await box(create);
    const tabs = await box(page.getByTestId("nav-bottom"));
    expect(createBox.y + createBox.height).toBeLessThanOrEqual(tabs.y);
  });
});
