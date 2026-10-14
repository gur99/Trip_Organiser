import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { signIn } from "./support/auth";
import { solidPng } from "./support/png";
import {
  addMember,
  coverFiles,
  findTripIdByName,
  getTrip,
  isoDay,
  seedTrip,
} from "./support/trips";
import { createUser } from "./support/users";

const PHOTO = solidPng(800, 400);
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const TEXT = {
  en: {
    name: "Trip name",
    destination: "Destination (optional)",
    start: "Start date",
    end: "End date",
    create: "Create trip",
    upcoming: "Upcoming",
    save: "Save changes",
    saved: "Changes saved",
    deleteTrip: "Delete trip",
    confirmLabel: "Type the trip name to confirm",
    confirm: "Delete permanently",
    deleted: "Trip deleted",
    notFound: "This trip isn't available",
    longTrip: /This trip is 400 days long/,
  },
  he: {
    name: "שם הטיול",
    destination: "יעד (לא חובה)",
    start: "תאריך התחלה",
    end: "תאריך סיום",
    create: "יצירת הטיול",
    upcoming: "בקרוב",
    save: "שמירת השינויים",
    saved: "השינויים נשמרו",
    deleteTrip: "מחיקת הטיול",
    confirmLabel: "הקלידו את שם הטיול לאישור",
    confirm: "מחיקה לצמיתות",
    deleted: "הטיול נמחק",
    notFound: "הטיול הזה לא זמין",
    longTrip: /הטיול הזה נמשך 400 ימים/,
  },
} as const;

const unique = (name: string) => `${name} ${randomUUID().slice(0, 6)}`;
const tripUrl = /\/trips\/[0-9a-f-]{36}$/;

async function axe(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(results.violations, label).toEqual([]);
}

for (const locale of ["en", "he"] as const) {
  const t = TEXT[locale];

  test.describe(`trips (${locale})`, () => {
    test("creates a trip with a cover and finds it on the dashboard", async ({
      page,
    }) => {
      const user = await createUser({ prefix: "create-trip", locale });
      await signIn(page, user);
      await page.goto("/trips/new");
      await expect(page.locator("html")).toHaveAttribute(
        "dir",
        locale === "he" ? "rtl" : "ltr",
      );

      const name = unique(locale === "he" ? "טיול לנגב" : "Negev Trek");
      await page.getByLabel(t.name).fill(name);
      await page.getByLabel(t.destination).fill("Mitzpe Ramon");
      await page.getByLabel(t.start).fill(isoDay(10));
      await page.getByLabel(t.end).fill(isoDay(12));
      await page.getByTestId("cover-input").setInputFiles({
        name: "desert.png",
        mimeType: "image/png",
        buffer: PHOTO,
      });
      await page.getByRole("button", { name: t.create }).click();

      await expect(page).toHaveURL(tripUrl);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
      await expect(page.locator("header img")).toBeVisible();
      const tripId = await findTripIdByName(name);
      // A cover and its thumbnail, both re-encoded as WebP in the browser.
      const files = await coverFiles(tripId);
      expect(files).toHaveLength(2);
      expect(files.every((file) => file.endsWith(".webp"))).toBe(true);

      await page.goto("/");
      const upcoming = page.getByTestId("trips-upcoming");
      await expect(
        upcoming.getByRole("heading", {
          level: 2,
          name: new RegExp(t.upcoming),
        }),
      ).toBeVisible();
      const card = upcoming.getByTestId("trip-card").filter({ hasText: name });
      await expect(card).toBeVisible();
      await expect(card.locator("img")).toBeVisible();
    });

    test("warns about trips over 365 days without blocking them", async ({
      page,
    }) => {
      const user = await createUser({ prefix: "long-trip", locale });
      await signIn(page, user);
      await page.goto("/trips/new");

      const name = unique("Long Journey");
      await page.getByLabel(t.name).fill(name);
      await page.getByLabel(t.start).fill(isoDay(5));
      // 365 calendar days (both ends count) is not "long" yet.
      await page.getByLabel(t.end).fill(isoDay(5 + 364));
      await expect(page.getByTestId("long-trip-warning")).toHaveCount(0);
      await page.getByLabel(t.end).fill(isoDay(5 + 399));
      await expect(page.getByTestId("long-trip-warning")).toHaveText(
        t.longTrip,
      );

      await page.getByRole("button", { name: t.create }).click();
      await expect(page).toHaveURL(tripUrl);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    });

    test("the Owner edits trip details", async ({ page }) => {
      const user = await createUser({ prefix: "edit-trip", locale });
      const tripId = await seedTrip(user.id, { name: unique("Before") });
      await signIn(page, user);
      await page.goto(`/trips/${tripId}/settings`);

      const renamed = unique(locale === "he" ? "אחרי" : "After");
      await page.getByLabel(t.name).fill(renamed);
      await page.getByRole("button", { name: t.save }).click();
      await expect(page.getByText(t.saved)).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(renamed);
      expect((await getTrip(tripId))?.name).toBe(renamed);
    });

    test("the Owner deletes the trip by typing its name", async ({ page }) => {
      const user = await createUser({ prefix: "delete-trip", locale });
      const name = unique("Delete Me");
      const tripId = await seedTrip(user.id, { name });
      const editor = await createUser({ prefix: "delete-editor" });
      await addMember(tripId, editor.id);
      await signIn(page, user);
      await page.goto(`/trips/${tripId}/settings`);

      // Give the trip a cover first, so deletion has files to remove.
      await page.getByTestId("cover-input").setInputFiles({
        name: "cover.png",
        mimeType: "image/png",
        buffer: PHOTO,
      });
      await expect(
        page.getByRole("img", { name: new RegExp(name) }).first(),
      ).toBeVisible();
      await expect.poll(() => coverFiles(tripId)).toHaveLength(2);

      await page.getByRole("button", { name: t.deleteTrip }).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toContainText(name);
      const confirm = dialog.getByRole("button", { name: t.confirm });
      await expect(confirm).toBeDisabled();
      await dialog.getByLabel(t.confirmLabel).fill(name.toLowerCase());
      await expect(confirm).toBeDisabled();
      await dialog.getByLabel(t.confirmLabel).fill(name);
      await expect(confirm).toBeEnabled();
      await confirm.click();

      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByText(t.deleted)).toBeVisible();
      expect(await getTrip(tripId)).toBeNull();
      expect(await coverFiles(tripId)).toEqual([]);

      const response = await page.goto(`/trips/${tripId}`);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        t.notFound,
      );
    });

    test("trip pages have no detectable WCAG A/AA violations", async ({
      page,
    }) => {
      const user = await createUser({ prefix: "a11y-trips", locale });
      const tripId = await seedTrip(user.id, {
        name: unique(locale === "he" ? "טיול נגישות" : "Accessible Trip"),
        destination: "Eilat",
      });
      const editor = await createUser({ prefix: "a11y-editor" });
      await addMember(tripId, editor.id);
      await signIn(page, user);

      for (const path of [
        "/",
        "/trips/new",
        `/trips/${tripId}`,
        `/trips/${tripId}/equipment`,
        `/trips/${tripId}/settings`,
      ]) {
        await page.goto(path);
        await axe(page, path);
      }
      await page.getByRole("button", { name: t.deleteTrip }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await axe(page, "delete dialog");

      await page.goto(`/trips/${randomUUID()}`);
      await axe(page, "trip not found");
    });
  });
}

test.describe("trip access and dashboard", () => {
  test("groups trips as Active, Upcoming and Past", async ({ page }) => {
    const user = await createUser({ prefix: "groups" });
    const active = unique("Now");
    const upcoming = unique("Soon");
    const past = unique("Done");
    await seedTrip(user.id, {
      name: past,
      startDate: isoDay(-20),
      endDate: isoDay(-18),
    });
    await seedTrip(user.id, {
      name: upcoming,
      startDate: isoDay(20),
      endDate: isoDay(22),
    });
    await seedTrip(user.id, {
      name: active,
      startDate: isoDay(-2),
      endDate: isoDay(2),
    });
    await signIn(page, user);
    await page.goto("/");

    await expect(page.getByTestId("trips-active")).toContainText(active);
    await expect(page.getByTestId("trips-upcoming")).toContainText(upcoming);
    await expect(page.getByTestId("trips-past")).toContainText(past);
    const order = await page
      .locator("[data-testid^=trips-]")
      .evaluateAll((sections) => sections.map((s) => s.dataset.testid));
    expect(order).toEqual(["trips-active", "trips-upcoming", "trips-past"]);
  });

  test("a non-member who guesses a trip URL gets 404 and learns nothing", async ({
    page,
  }) => {
    const owner = await createUser({ prefix: "private-owner" });
    const secret = unique("Secret Trip");
    const tripId = await seedTrip(owner.id, { name: secret });
    const outsider = await createUser({ prefix: "guesser" });
    await signIn(page, outsider);

    for (const path of [
      `/trips/${tripId}`,
      `/trips/${tripId}/settings`,
      `/trips/${randomUUID()}`,
      "/trips/not-a-trip-id",
    ]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "This trip isn't available",
      );
      await expect(page.getByText(secret)).toHaveCount(0);
    }
  });

  test("an Editor sees trip details but cannot edit or delete", async ({
    page,
  }) => {
    const owner = await createUser({ prefix: "owner-of-shared" });
    const name = unique("Shared Trip");
    const tripId = await seedTrip(owner.id, { name });
    const editor = await createUser({ prefix: "shared-editor" });
    await addMember(tripId, editor.id);
    await signIn(page, editor);

    await page.goto(`/trips/${tripId}/settings`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect(
      page.getByText("Only the trip owner can change these details."),
    ).toBeVisible();
    await expect(page.getByLabel("Trip name")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Delete trip" })).toHaveCount(
      0,
    );
    await expect(page.getByTestId("cover-input")).toHaveCount(0);
  });

  test("a version conflict keeps the user's input", async ({
    page,
    context,
  }) => {
    const user = await createUser({ prefix: "conflict" });
    const tripId = await seedTrip(user.id, { name: unique("Original") });
    await signIn(page, user);
    const other = await context.newPage();
    await page.goto(`/trips/${tripId}/settings`);
    await other.goto(`/trips/${tripId}/settings`);

    // Another tab saves first.
    const first = unique("Saved elsewhere");
    await other.getByLabel("Trip name").fill(first);
    await other.getByRole("button", { name: "Save changes" }).click();
    await expect(other.getByText("Changes saved")).toBeVisible();

    // This tab still has the old version: nothing is overwritten.
    await page.getByLabel("Description (optional)").fill("My packing notes");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Someone saved changes first")).toBeVisible();
    await expect(page.getByLabel("Description (optional)")).toHaveValue(
      "My packing notes",
    );
    expect((await getTrip(tripId))?.name).toBe(first);
    expect((await getTrip(tripId))?.description).toBeNull();

    // Discarding shows the latest values; then saving works again.
    await page
      .getByRole("button", { name: "Discard mine and show the latest" })
      .click();
    await expect(page.getByLabel("Trip name")).toHaveValue(first);
    await page.getByLabel("Description (optional)").fill("My packing notes");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Changes saved")).toBeVisible();
    const saved = await getTrip(tripId);
    expect(saved?.name).toBe(first);
    expect(saved?.description).toBe("My packing notes");
  });

  test("section tabs scroll and keep the current section in view", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "The tabs overflow only on narrow screens");
    const user = await createUser({ prefix: "tabs", locale: "he" });
    const tripId = await seedTrip(user.id, { name: unique("Tabs") });
    await signIn(page, user);

    for (const section of ["settings", "participants", ""]) {
      await page.goto(`/trips/${tripId}${section ? `/${section}` : ""}`);
      const nav = page.getByTestId("trip-sections");
      const current = nav.locator('[aria-current="page"]');
      await expect(current).toBeVisible();
      const navBox = (await nav.boundingBox())!;
      await expect
        .poll(async () => {
          const box = (await current.boundingBox())!;
          return (
            box.x >= navBox.x && box.x + box.width <= navBox.x + navBox.width
          );
        })
        .toBe(true);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    }
    // More tabs are hidden at the end (left, in Hebrew): the hint is shown.
    await expect(page.getByTestId("trip-sections-more-end")).toHaveAttribute(
      "data-visible",
      "true",
    );
  });
});
