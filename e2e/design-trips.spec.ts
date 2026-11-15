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
    longType: "Multi-generational family reunion week",
    deleteTrip: "Delete trip",
    confirmLabel: "Type the trip name to confirm",
    confirm: "Delete permanently",
    lost: [
      "Trip details, dates and the cover photo",
      "Everything shared in this trip",
      "Your personal checklist (empty)",
      "Every other participant's private checklist (only they can see what's on it)",
      "1 other participant will lose access.",
    ],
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
    longType: "מפגש משפחתי רב-דורי בסוף שבוע ארוך",
    deleteTrip: "מחיקת הטיול",
    confirmLabel: "הקלידו את שם הטיול לאישור",
    confirm: "מחיקה לצמיתות",
    lost: [
      "פרטי הטיול, התאריכים ותמונת השער",
      "כל מה ששותף בטיול",
      "רשימת הציוד האישית שלך (ריקה)",
      "רשימת הציוד הפרטית של כל משתתף אחר (רק הם רואים מה יש בה)",
      "משתתף אחד נוסף יאבד את הגישה.",
    ],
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

for (const locale of ["en", "he"] as const) {
  const t = TEXT[locale];

  test.describe(`final quality checks (${locale})`, () => {
    test("a long custom type wraps in its stat tile instead of being cut", async ({
      page,
    }) => {
      const user = await createUser({ prefix: "long-type", locale });
      const tripId = await seedTrip(user.id, {
        name: unique("Reunion"),
        tripType: "custom",
        customTypeLabel: t.longType,
      });
      await signIn(page, user);
      await page.goto(`/trips/${tripId}`);

      const tile = page.getByTestId("trip-stats").getByText(t.longType);
      await expect(tile).toBeVisible();
      // The whole label is shown: no element in the tile ends in an ellipsis or
      // clips its text, and the page does not overflow.
      const fits = await tile.evaluate((element) => {
        const statTile = element.closest('[data-slot="stat-tile"]')!;
        return [...statTile.querySelectorAll("*")].every((node) => {
          const style = getComputedStyle(node);
          if (style.display === "inline") return true;
          return (
            style.textOverflow !== "ellipsis" &&
            node.scrollWidth <= node.clientWidth + 1
          );
        });
      });
      expect(fits).toBe(true);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      ).toBeLessThanOrEqual(0);
    });

    test("section tabs show hidden tabs and bring the current one fully into view", async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, "The tabs overflow only on narrow screens");
      const user = await createUser({ prefix: "tabs-clear", locale });
      const tripId = await seedTrip(user.id, { name: unique("Tabs") });
      await signIn(page, user);

      for (const section of [
        "",
        "equipment",
        "map",
        "tasks",
        "participants",
        "settings",
      ]) {
        await page.goto(`/trips/${tripId}${section ? `/${section}` : ""}`);
        const nav = page.getByTestId("trip-sections");
        const current = nav.locator('[aria-current="page"]');
        await expect(current).toBeVisible();
        // Wait for the strip to settle, then measure against the visible fades.
        await expect
          .poll(async () => {
            const navBox = await box(nav);
            const tab = await box(current);
            const hint = async (side: "start" | "end") =>
              (await page
                .getByTestId(`trip-sections-more-${side}`)
                .getAttribute("data-visible")) === "true";
            // Physical sides: start is left in English, right in Hebrew.
            const [leftHint, rightHint] =
              locale === "en"
                ? [await hint("start"), await hint("end")]
                : [await hint("end"), await hint("start")];
            const fade = 48;
            const left = tab.x - navBox.x;
            const right = navBox.x + navBox.width - (tab.x + tab.width);
            return (
              left >= (leftHint ? fade : 0) && right >= (rightHint ? fade : 0)
            );
          })
          .toBe(true);
      }
      // Hidden tabs are announced visually at the edge where they are.
      await expect(
        page.getByTestId("trip-sections-more-start"),
      ).toHaveAttribute("data-visible", "true");
      await page.goto(`/trips/${tripId}`);
      await expect(page.getByTestId("trip-sections-more-end")).toHaveAttribute(
        "data-visible",
        "true",
      );
    });

    test("date inputs read left to right and save the same ISO dates in any language", async ({
      page,
    }) => {
      const user = await createUser({ prefix: "dates", locale });
      await signIn(page, user);
      await page.goto("/trips/new");
      await expect(page.locator("html")).toHaveAttribute(
        "dir",
        locale === "he" ? "rtl" : "ltr",
      );

      const start = page.getByLabel(t.start);
      const end = page.getByLabel(t.end);
      await expect(start).toHaveAttribute("dir", "ltr");
      await expect(end).toHaveAttribute("dir", "ltr");
      const name = unique("Dates");
      await page.getByLabel(t.name).fill(name);
      await start.fill("2027-04-12");
      await end.fill("2027-04-14");
      await expect(start).toHaveValue("2027-04-12");
      await expect(page.getByTestId("trip-length-chip")).toHaveText(
        t.threeDays,
      );
      await page.getByRole("button", { name: t.create }).click();

      await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
      const saved = await getTrip(await findTripIdByName(name));
      expect(saved?.start_date).toBe("2027-04-12");
      expect(saved?.end_date).toBe("2027-04-14");
    });

    test("the deletion sheet is accurate, gated by the name and usable with the keyboard open", async ({
      page,
      isMobile,
    }) => {
      const user = await createUser({ prefix: "delete-qa", locale });
      const name = unique(locale === "he" ? "למחיקה" : "To delete");
      const tripId = await seedTrip(user.id, { name });
      const editor = await createUser({ prefix: "delete-qa-editor" });
      await addMember(tripId, editor.id);
      await signIn(page, user);
      await page.goto(`/trips/${tripId}/settings`);
      await page.getByRole("button", { name: t.deleteTrip }).click();

      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toContainText(name);
      for (const line of t.lost) await expect(dialog).toContainText(line);

      // A phone with the on-screen keyboard open has much less height.
      if (isMobile) await page.setViewportSize({ width: 375, height: 420 });
      const field = dialog.getByLabel(t.confirmLabel);
      const confirm = dialog.getByRole("button", { name: t.confirm });
      await field.fill(name.slice(0, -1));
      await expect(confirm).toBeDisabled();
      await field.fill(` ${name} `);
      await expect(confirm).toBeEnabled();

      // Everything stays reachable inside the sheet.
      await confirm.scrollIntoViewIfNeeded();
      await expect(confirm).toBeInViewport();
      await field.scrollIntoViewIfNeeded();
      await expect(field).toBeInViewport();

      // Keyboard: focus stays inside the dialog, and Esc closes it.
      await field.focus();
      for (let index = 0; index < 4; index++) {
        await page.keyboard.press("Tab");
        expect(
          await dialog.evaluate((element) =>
            element.contains(document.activeElement),
          ),
        ).toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      expect(await getTrip(tripId)).not.toBeNull();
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
