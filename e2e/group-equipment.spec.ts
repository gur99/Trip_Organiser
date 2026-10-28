import { randomUUID } from "node:crypto";

import { type Browser, expect, type Page, test } from "@playwright/test";

import { expectNoViolations } from "./support/a11y";
import { setLocaleCookie, signIn } from "./support/auth";
import {
  equipmentText,
  getShares,
  itemNames,
  personalNames,
  seedItems,
  setShareElsewhere,
} from "./support/equipment";
import { removeParticipant } from "./support/tasks";
import { addMember, seedTrip } from "./support/trips";
import { createUser, type TestUser } from "./support/users";

const PEOPLE = {
  en: { owner: "Maya Cohen", editor: "Daniel Levi", third: "Noa Friedman" },
  he: { owner: "מאיה כהן", editor: "דניאל לוי", third: "נועה פרידמן" },
} as const;
const ITEMS = {
  en: { tent: "Tent", chair: "Camp chair" },
  he: { tent: "אוהל", chair: "כיסא מתקפל" },
} as const;
type Locale = keyof typeof PEOPLE;

/** Changes made in another browser arrive through Realtime and a refetch. */
const LIVE = { timeout: 15_000 };

const unique = (name: string) => `${name} ${randomUUID().slice(0, 6)}`;
const equipmentPath = (tripId: string) => `/trips/${tripId}/equipment`;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sheet = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) =>
  page.locator("[data-item-open]", { hasText: name });
const shareRow = (page: Page, person: string) =>
  sheet(page).getByTestId("share-row").filter({ hasText: person });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const horizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** A second, independent browser (its own cookies and storage), signed in. */
async function secondBrowser(browser: Browser, user: TestUser, locale: Locale) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: test.info().project.use.viewport ?? undefined,
  });
  const page = await context.newPage();
  await setLocaleCookie(page, locale);
  await signIn(page, user);
  return { context, page };
}

/** An Owner, an Editor and a third participant with a shared trip. */
async function sharedTrip(locale: Locale, prefix: string, extra = 0) {
  const names = PEOPLE[locale];
  const [owner, editor, third, ...others] = await Promise.all([
    createUser({ prefix: `${prefix}-o`, displayName: names.owner, locale }),
    createUser({ prefix: `${prefix}-e`, displayName: names.editor, locale }),
    createUser({ prefix: `${prefix}-t`, displayName: names.third, locale }),
    ...Array.from({ length: extra }, (_, n) =>
      createUser({
        prefix: `${prefix}-x${n}`,
        displayName: `${names.third} ${n + 2}`,
        locale,
      }),
    ),
  ]);
  const tripId = await seedTrip(owner.id, {
    name: unique("Galilee Camping Weekend"),
  });
  for (const person of [editor, third, ...others]) {
    await addMember(tripId, person.id);
  }
  return { owner, editor, third, others, tripId };
}

for (const locale of ["en", "he"] as const) {
  const t = equipmentText(locale);
  const names = PEOPLE[locale];
  const items = ITEMS[locale];
  const status = (key: "not_ready" | "ready" | "packed") => t(`status.${key}`);
  const increase = (person: string, item: string) =>
    t("sheet.increase", { name: person, item });
  const decrease = (person: string, item: string) =>
    t("sheet.decrease", { name: person, item });
  const filterChip = (page: Page, key: "all" | "unassigned" | "not_packed") =>
    page.getByRole("group", { name: t("filters.label") }).getByRole("button", {
      name: new RegExp(`^${escape(t(`filters.${key}`))}\\s*\\d+$`),
    });

  test.describe(`group equipment (${locale})`, () => {
    test.beforeEach(async ({ page }) => {
      await setLocaleCookie(page, locale);
    });

    test("journey A: a tent split 2 + 1 + 1 in one Save, seen live elsewhere; over-allocation is impossible", async ({
      page,
      browser,
    }) => {
      const { owner, editor, tripId } = await sharedTrip(locale, "eq-a");
      await signIn(page, owner);
      const other = await secondBrowser(browser, editor, locale);
      await page.goto(equipmentPath(tripId));
      await other.page.goto(equipmentPath(tripId));
      await expect(
        page.getByRole("heading", { name: t("empty.title") }),
      ).toBeVisible();

      await page.getByLabel(t("quickAdd.label")).fill(items.tent);
      await page
        .getByRole("spinbutton", { name: t("quickAdd.quantity") })
        .fill("4");
      await page.getByRole("button", { name: t("quickAdd.submit") }).click();
      await expect(toast(page, t("toast.added"))).toBeVisible();
      await expect(row(other.page, items.tent)).toBeVisible(LIVE);

      await row(page, items.tent).click();
      const plus = (person: string) =>
        sheet(page).getByRole("button", {
          name: increase(person, items.tent),
        });
      await plus(names.owner).click();
      await plus(names.owner).click();
      await plus(names.editor).click();
      await plus(names.third).click();
      // Nothing is left, so no stepper can go further (the cap is the remainder).
      for (const person of [names.owner, names.editor, names.third]) {
        await expect(plus(person)).toBeDisabled();
      }
      // Nothing is saved until Save, and then all at once.
      expect(Object.keys(await getShares(await itemId()))).toHaveLength(0);
      await sheet(page)
        .getByRole("button", { name: t("sheet.save") })
        .click();
      await expect(toast(page, t("toast.assigned"))).toBeVisible();
      const saved = await getShares(await itemId());
      expect(
        Object.values(saved)
          .map((share) => share.quantity)
          .sort(),
      ).toEqual([1, 1, 2]);
      await page.keyboard.press("Escape");

      const otherRow = row(other.page, items.tent);
      await expect(otherRow).toContainText(names.owner, LIVE);
      await expect(otherRow).toContainText("×2");
      await expect(otherRow).toContainText(t("state.not_ready"));
      await other.context.close();

      async function itemId() {
        const id = await page
          .locator("[data-item-open]", { hasText: items.tent })
          .getAttribute("data-item-open");
        return id!;
      }
    });

    test("journey B and the tent example: one person brings the rest, statuses move live, a reset is warned before Save", async ({
      page,
      browser,
    }) => {
      const { owner, editor, tripId } = await sharedTrip(locale, "eq-b");
      const ids = await seedItems(tripId, [
        {
          name: items.tent,
          quantity: 4,
          category: "shelter",
          shares: [
            [owner.id, 2, "packed"],
            [editor.id, 2, "ready"],
          ],
        },
        {
          name: items.chair,
          quantity: 6,
          category: "other",
          shares: [[owner.id, 2, "packed"]],
        },
      ]);
      await signIn(page, owner);
      await page.goto(equipmentPath(tripId));
      // The tent: 2 Packed + 2 Ready shows Ready, and progress counts units.
      await expect(row(page, items.tent)).toContainText(t("state.ready"));
      await expect(
        page.getByText(t("progress.label", { packed: 4, required: 10 })),
      ).toBeVisible();
      await expect(row(page, items.chair)).toContainText(
        t("state.partial", { count: 4 }),
      );

      // Journey B: the Editor brings everything that is left.
      const other = await secondBrowser(browser, editor, locale);
      await other.page.goto(equipmentPath(tripId));
      await row(other.page, items.chair).click();
      // The top action (the participant's own row offers the same, as an icon).
      await sheet(other.page)
        .getByRole("button", { name: t("sheet.bringRest", { count: 4 }) })
        .first()
        .click();
      await expect(toast(other.page, t("toast.assigned"))).toBeVisible();
      await expect
        .poll(
          async () => (await getShares(ids[items.chair]))[editor.id]?.quantity,
        )
        .toBe(4);

      // They mark their share Ready; the Owner sees it without reloading.
      await sheet(other.page)
        .getByRole("button", {
          name: t("sheet.statusButton", {
            name: names.editor,
            item: items.chair,
            status: status("not_ready"),
            next: status("ready"),
          }),
        })
        .click();
      await expect
        .poll(
          async () => (await getShares(ids[items.chair]))[editor.id]?.status,
        )
        .toBe("ready");
      // Owner 2 Packed + Editor 4 Ready: the least prepared share decides.
      await expect(row(page, items.chair)).toContainText(
        t("state.ready"),
        LIVE,
      );
      await other.context.close();

      // Growing the Owner's Packed share: the warning names the share before Save.
      await row(page, items.chair).click();
      await sheet(page)
        .getByRole("button", { name: decrease(names.editor, items.chair) })
        .click();
      await sheet(page)
        .getByRole("button", { name: increase(names.owner, items.chair) })
        .click();
      const warning = t.markup("sheet.resetWarningMine", {
        item: items.chair,
        count: 2,
        status: status("packed"),
      });
      await expect(sheet(page).getByRole("status")).toContainText(warning);
      expect((await getShares(ids[items.chair]))[owner.id]).toEqual({
        quantity: 2,
        status: "packed",
      });
      await sheet(page)
        .getByRole("button", { name: t("sheet.save") })
        .click();
      await expect(
        toast(page, t.markup("toast.statusResetMine", { item: items.chair })),
      ).toBeVisible();
      const after = await getShares(ids[items.chair]);
      expect(after[owner.id]).toEqual({ quantity: 3, status: "not_ready" });
      expect(after[editor.id]?.quantity).toBe(3);
      await expectNoViolations(page, "item sheet after a reset");
    });

    test("filters: All, Not fully packed and Unassigned follow the packing rules with exact counts", async ({
      page,
    }) => {
      const { owner, editor, tripId } = await sharedTrip(locale, "eq-f");
      await seedItems(tripId, [
        // 4 of 4 packed: the only fully packed item.
        { name: "Tent", quantity: 4, shares: [[owner.id, 4, "packed"]] },
        // 3 of 4 packed, the last one Ready.
        {
          name: "Camp chair",
          quantity: 4,
          shares: [
            [owner.id, 3, "packed"],
            [editor.id, 1, "ready"],
          ],
        },
        // All assigned but Ready.
        { name: "Cooler", quantity: 2, shares: [[editor.id, 2, "ready"]] },
        // Some units unassigned (the assigned ones are packed).
        { name: "Lantern", quantity: 4, shares: [[owner.id, 3, "packed"]] },
        // No units assigned.
        { name: "Water container", quantity: 2 },
      ]);
      await signIn(page, owner);
      await page.goto(equipmentPath(tripId));

      // Progress counts units, not items: 10 of 16 packed, 3 ready, 3 unassigned.
      await expect(
        page.getByText(t("progress.label", { packed: 10, required: 16 })),
      ).toBeVisible();
      await expect(
        page.getByText(t("progress.unassigned", { count: 3 })),
      ).toBeVisible();
      await expect(filterChip(page, "all")).toHaveAccessibleName(
        new RegExp(`5$`),
      );
      await expect(filterChip(page, "all")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(filterChip(page, "not_packed")).toHaveAccessibleName(
        new RegExp(`4$`),
      );
      await expect(filterChip(page, "unassigned")).toHaveAccessibleName(
        new RegExp(`2$`),
      );

      await filterChip(page, "not_packed").click();
      await expect(page).toHaveURL(/\?filter=not_packed$/);
      await expect(page.locator("[data-item-open]")).toHaveCount(4);
      await expect(row(page, "Tent")).toHaveCount(0);
      for (const name of [
        "Camp chair",
        "Cooler",
        "Lantern",
        "Water container",
      ]) {
        await expect(row(page, name)).toBeVisible();
      }
      await page.reload();
      await expect(filterChip(page, "not_packed")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      // On a phone the chips scroll sideways; the chosen one is scrolled into view.
      await expect(filterChip(page, "not_packed")).toBeInViewport({ ratio: 1 });
      await expect(page.locator("[data-item-open]")).toHaveCount(4);

      await filterChip(page, "unassigned").click();
      await expect(page.locator("[data-item-open]")).toHaveCount(2);
      await expect(row(page, "Lantern")).toBeVisible();
      await expect(row(page, "Water container")).toBeVisible();

      await filterChip(page, "all").click();
      await expect(page).toHaveURL(
        new RegExp(`${escape(equipmentPath(tripId))}$`),
      );
      await expect(page.locator("[data-item-open]")).toHaveCount(5);

      // Everything packed: Not fully packed is a success message, All still lists it.
      const packedTrip = await seedTrip(owner.id, { name: unique("Day Hike") });
      await seedItems(packedTrip, [
        {
          name: "First-aid kit",
          quantity: 1,
          shares: [[owner.id, 1, "packed"]],
        },
        { name: "Trail map", quantity: 3, shares: [[owner.id, 3, "packed"]] },
      ]);
      await page.goto(`${equipmentPath(packedTrip)}?filter=not_packed`);
      await expect(
        page.getByRole("heading", { name: t("empty.notPackedTitle") }),
      ).toBeVisible();
      await expect(
        page.getByText(t("progress.allPacked", { count: 4 })),
      ).toBeVisible();
      await expectNoViolations(page, "Not fully packed, nothing left");
      await filterChip(page, "all").click();
      await expect(page.locator("[data-item-open]")).toHaveCount(2);
    });

    test("templates: deselect items, skip ones already listed; names stay English; the personal part starts off from the Group tab", async ({
      page,
    }) => {
      const { owner, tripId } = await sharedTrip(locale, "eq-t");
      await seedItems(tripId, [{ name: "tent", quantity: 1 }]);
      await signIn(page, owner);
      await page.goto(equipmentPath(tripId));

      await page
        .getByRole("button", { name: t("templateDialog.open") })
        .first()
        .click();
      await expectNoViolations(page, "template list");
      await sheet(page).locator('[data-template="camping"]').click();
      await expect(
        sheet(page).getByRole("heading", {
          name: t("templateDialog.groupTitle"),
        }),
      ).toBeVisible();
      // The personal part is shown apart and starts off from the Group tab (D54).
      const personalPart = sheet(page).getByTestId("template-personal");
      await expect(
        personalPart.getByRole("heading", {
          name: t("templateDialog.personalTitle"),
        }),
      ).toBeVisible();
      await expect(
        personalPart.getByRole("checkbox").first(),
      ).not.toBeChecked();
      await expect(
        personalPart
          .getByTestId("template-item")
          .filter({ has: page.getByText("Sleeping bag", { exact: true }) })
          .getByRole("checkbox"),
      ).not.toBeChecked();

      const templateRow = (name: string) =>
        sheet(page)
          .getByTestId("template-group")
          .getByTestId("template-item")
          .filter({
            has: page.getByText(name, { exact: true }),
          });
      await expect(templateRow("Tent")).toContainText(
        t("templateDialog.already"),
      );
      await expect(templateRow("Tent").getByRole("checkbox")).toBeDisabled();
      await templateRow("Tarp").getByRole("checkbox").click();
      await expectNoViolations(page, "template preview");
      await sheet(page)
        .getByRole("button", {
          name: t("templateDialog.apply", { count: 14 }),
        })
        .click();
      await expect(
        toast(page, t("toast.templateApplied", { added: 14, skipped: 0 })),
      ).toBeVisible();

      const stored = await itemNames(tripId);
      expect(stored).toContain("Camp stove");
      expect(stored).toContain("Trash bag roll");
      expect(stored).not.toContain("Tarp");
      expect(stored).not.toContain("Sleeping bag");
      expect(await personalNames(tripId, owner.id)).toEqual([]);
      expect(stored.filter((name) => name.toLowerCase() === "tent")).toEqual([
        "tent",
      ]);
      // User content is never translated: "Camp stove" stays English in Hebrew.
      await expect(row(page, "Camp stove")).toBeVisible();
      await expect(row(page, "Camp stove")).toContainText(
        t("state.unassigned"),
      );
    });

    test("a removed participant's share becomes unassigned live", async ({
      page,
    }) => {
      const { owner, editor, tripId } = await sharedTrip(locale, "eq-r");
      await seedItems(tripId, [
        {
          name: items.tent,
          quantity: 4,
          shares: [
            [owner.id, 2, "ready"],
            [editor.id, 2, "packed"],
          ],
        },
      ]);
      await signIn(page, owner);
      await page.goto(equipmentPath(tripId));
      await expect(row(page, items.tent)).toContainText(names.editor);

      await removeParticipant(owner, tripId, editor.id);
      await expect(row(page, items.tent)).toContainText(
        t("state.partial", { count: 2 }),
        LIVE,
      );
      await expect(row(page, items.tent)).not.toContainText(names.editor);
    });

    test("a Save based on numbers someone just changed is refused, and the draft is kept", async ({
      page,
    }) => {
      const { owner, tripId } = await sharedTrip(locale, "eq-s");
      const ids = await seedItems(tripId, [
        { name: items.tent, quantity: 4, shares: [[owner.id, 1, "not_ready"]] },
      ]);
      await signIn(page, owner);
      await page.goto(equipmentPath(tripId));
      await row(page, items.tent).click();
      const mine = sheet(page).getByRole("spinbutton", {
        name: t("sheet.shareLabel", { name: names.owner, item: items.tent }),
      });
      await sheet(page)
        .getByRole("button", { name: increase(names.owner, items.tent) })
        .click();
      await expect(mine).toHaveValue("2");

      // Another device changes the same share meanwhile.
      await setShareElsewhere(ids[items.tent], owner.id, 3);
      await expect(
        shareRow(page, names.owner).getByText(
          t("sheet.changedTo", { count: 3 }),
        ),
      ).toBeVisible(LIVE);

      await sheet(page)
        .getByRole("button", { name: t("sheet.save") })
        .click();
      await expect(
        sheet(page).getByText(t("errors.allocationChanged")),
      ).toBeVisible();
      await expect(mine).toHaveValue("2");
      expect((await getShares(ids[items.tent]))[owner.id]?.quantity).toBe(3);

      // Having seen the latest numbers, saving again applies the user's choice.
      await sheet(page)
        .getByRole("button", { name: t("sheet.save") })
        .click();
      await expect(toast(page, t("toast.assigned"))).toBeVisible();
      expect((await getShares(ids[items.tent]))[owner.id]?.quantity).toBe(2);
    });

    test("a long assignment sheet on a narrow phone keeps Save and Undo reachable, also with the keyboard open", async ({
      page,
    }) => {
      const { owner, tripId } = await sharedTrip(locale, "eq-m", 5);
      await seedItems(tripId, [{ name: items.tent, quantity: 8 }]);
      await page.setViewportSize({ width: 375, height: 812 });
      await signIn(page, owner);
      await page.goto(equipmentPath(tripId));
      await row(page, items.tent).click();

      const save = sheet(page).getByRole("button", { name: t("sheet.save") });
      // Eight rows do not fit, yet the action bar is on screen without scrolling.
      await expect(save).toBeInViewport({ ratio: 1 });

      // Rows: me first, then by name; the last one is the sixth "third" person.
      const lastPerson = `${names.third} 6`;
      const last = shareRow(page, lastPerson);
      await expect(sheet(page).getByTestId("share-row").last()).toContainText(
        lastPerson,
      );
      await last
        .getByRole("button", { name: increase(lastPerson, items.tent) })
        .click();
      await expect(save).toBeEnabled();
      await expect(
        sheet(page).getByRole("button", { name: t("sheet.discard") }),
      ).toBeVisible();

      // As on a phone: the field gets focus, then the on-screen keyboard opens and
      // shrinks the viewport (interactive-widget=resizes-content), here to 320 × 420.
      const input = last.getByRole("spinbutton");
      await input.focus();
      await page.setViewportSize({ width: 320, height: 420 });
      await input.fill("2");
      await expect(input).toBeInViewport({ ratio: 1 });
      await expect(save).toBeInViewport({ ratio: 1 });
      // The focused field sits above the action bar, never under it. The focus
      // keeper scrolls one animation frame after the resize, so wait for it rather
      // than reading the boxes once.
      const footer = sheet(page).locator('[data-slot="dialog-footer"]');
      await expect
        .poll(async () => {
          const inputBox = (await input.boundingBox())!;
          const footerBox = (await footer.boundingBox())!;
          return inputBox.y + inputBox.height - (footerBox.y + 0.5);
        })
        .toBeLessThanOrEqual(0);
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      const sheetOverflow = await sheet(page).evaluate(
        (element) => element.scrollWidth - element.clientWidth,
      );
      expect(sheetOverflow).toBeLessThanOrEqual(0);
      await expectNoViolations(page, "long sheet, keyboard open");
    });

    test("long, mixed-direction names wrap at 320 px without horizontal scrolling", async ({
      page,
    }) => {
      const { owner, tripId } = await sharedTrip(locale, "eq-l");
      const longName =
        "Two-person backpacking tent with rainfly אוהל גב זוגי עם יריעה חיצונית ומוטות אלומיניום";
      await seedItems(tripId, [
        {
          name: longName,
          quantity: 2,
          customCategory: "Evening gear · ציוד ערב",
          shares: [[owner.id, 1, "ready"]],
        },
      ]);
      await page.setViewportSize({ width: 320, height: 720 });
      await signIn(page, owner);
      await page.goto(equipmentPath(tripId));
      await expect(row(page, longName)).toBeVisible();
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      // Each state has a text label, not only a color.
      await expect(row(page, longName)).toContainText(
        t("state.partial", { count: 1 }),
      );
      await row(page, longName).click();
      await expect(
        sheet(page).getByRole("heading", { name: longName }),
      ).toBeVisible();
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      await expectNoViolations(page, "long names at 320 px");
    });

    test("keyboard: open, assign and save without a pointer; focus returns to the item", async ({
      page,
    }) => {
      const { owner, tripId } = await sharedTrip(locale, "eq-k");
      await seedItems(tripId, [{ name: items.tent, quantity: 3 }]);
      await signIn(page, owner);
      await page.goto(equipmentPath(tripId));

      await row(page, items.tent).focus();
      await page.keyboard.press("Enter");
      await expect(sheet(page)).toBeVisible();
      const mine = sheet(page).getByRole("spinbutton", {
        name: t("sheet.shareLabel", { name: names.owner, item: items.tent }),
      });
      for (let step = 0; step < 30; step++) {
        if (
          await mine.evaluate((element) => element === document.activeElement)
        )
          break;
        await page.keyboard.press("Tab");
      }
      await expect(mine).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("ArrowUp");
      await expect(mine).toHaveValue("2");
      await page.keyboard.press("Enter");
      await expect(toast(page, t("toast.assigned"))).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(sheet(page)).toHaveCount(0);
      await expect(row(page, items.tent)).toBeFocused();
      await expect(row(page, items.tent)).toContainText("×2");
    });

    test("details: per-field edits and the required quantity; deleting asks first", async ({
      page,
    }) => {
      const { owner, tripId } = await sharedTrip(locale, "eq-d");
      const ids = await seedItems(tripId, [
        {
          name: items.tent,
          quantity: 4,
          shares: [[owner.id, 2, "packed"]],
        },
      ]);
      await signIn(page, owner);
      await page.goto(equipmentPath(tripId));
      await row(page, items.tent).click();
      await sheet(page)
        .getByRole("button", { name: t("sheet.editDetails") })
        .click();
      await sheet(page)
        .getByLabel(t("details.category"))
        .selectOption("shelter");
      const required = sheet(page).getByRole("spinbutton", {
        name: t("details.quantity"),
      });
      // It can never go below what is already assigned.
      await expect(
        sheet(page).getByText(t("details.quantityHint", { assigned: 2 })),
      ).toBeVisible();
      await required.fill("5");
      await expectNoViolations(page, "details");
      await sheet(page)
        .getByRole("button", { name: t("details.save") })
        .click();
      await expect(toast(page, t("toast.saved"))).toBeVisible();
      // Back in the assignments view; the list behind it shows the new details.
      await expect(
        sheet(page).getByRole("button", { name: t("sheet.save") }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("heading", { name: t("categories.shelter") }),
      ).toBeVisible();
      await expect(row(page, items.tent)).toContainText(
        t("state.partial", { count: 3 }),
      );

      await row(page, items.tent).click();
      await sheet(page)
        .getByRole("button", { name: t("sheet.delete") })
        .click();
      const confirm = page.getByRole("alertdialog");
      await expect(confirm).toContainText(t("deleteDialog.prepared"));
      await expectNoViolations(page, "delete dialog");
      await confirm
        .getByRole("button", { name: t("deleteDialog.confirm") })
        .click();
      await expect(toast(page, t("toast.deleted"))).toBeVisible();
      await expect(row(page, items.tent)).toHaveCount(0);
      expect(await getShares(ids[items.tent])).toEqual({});
    });
  });
}
