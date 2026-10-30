import { randomUUID } from "node:crypto";

import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from "@playwright/test";

import { expectNoViolations } from "./support/a11y";
import { setLocaleCookie, signIn } from "./support/auth";
import {
  appText,
  equipmentText,
  getShares,
  itemNames,
  personalNames,
  personalRows,
  seedItems,
  seedPersonalItems,
} from "./support/equipment";
import { addMember, memberRole, seedTrip } from "./support/trips";
import { createUser, type TestUser } from "./support/users";

const PEOPLE = {
  en: { owner: "Maya Cohen", editor: "Daniel Levi" },
  he: { owner: "מאיה כהן", editor: "דניאל לוי" },
} as const;
const ITEMS = {
  en: { tent: "Tent", sunscreen: "Sunscreen", socks: "Wool socks" },
  he: { tent: "אוהל", sunscreen: "קרם הגנה", socks: "גרבי צמר" },
} as const;
type Locale = keyof typeof PEOPLE;

/** Changes made in another browser arrive through Realtime and a refetch. */
const LIVE = { timeout: 15_000 };

const unique = (name: string) => `${name} ${randomUUID().slice(0, 6)}`;
const equipmentPath = (tripId: string) => `/trips/${tripId}/equipment`;
const minePath = (tripId: string) => `${equipmentPath(tripId)}?tab=mine`;
const sheet = (page: Page) => page.getByRole("dialog");
const confirmDialog = (page: Page) => page.getByRole("alertdialog");
const personalRow = (page: Page, name: string) =>
  page.getByTestId("personal-item").filter({ hasText: name });
const openButton = (page: Page, name: string) =>
  personalRow(page, name).locator("[data-personal-open]");
const groupRow = (page: Page, name: string) =>
  page.locator("[data-item-open]", { hasText: name });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });

/**
 * Everything a browser context sends and receives: request URLs and bodies,
 * response bodies (HTML, RSC payloads, Server Action results, REST) and Realtime
 * frames, so a privacy sweep can search all of it for a marker.
 */
function recordTraffic(context: BrowserContext) {
  const urls: string[] = [];
  const bodies: string[] = [];
  const frames: string[] = [];
  const pending: Promise<unknown>[] = [];
  context.on("request", (request) => {
    urls.push(request.url());
    const data = request.postData();
    if (data) bodies.push(data);
  });
  context.on("response", (response) => {
    // Redirects and aborted requests have no body.
    pending.push(
      response.body().then(
        (body) => bodies.push(body.toString("utf8")),
        () => undefined,
      ),
    );
  });
  const watch = (page: Page) =>
    page.on("websocket", (socket) => {
      socket.on("framereceived", (frame) => frames.push(String(frame.payload)));
      socket.on("framesent", (frame) => frames.push(String(frame.payload)));
    });
  context.pages().forEach(watch);
  context.on("page", watch);
  return {
    urls,
    frames,
    /** Every body, once all responses seen so far have finished. */
    async bodies() {
      await Promise.all(pending);
      return bodies;
    },
  };
}

/** A second, independent browser (its own cookies and storage), signed in. */
async function secondBrowser(browser: Browser, user: TestUser, locale: Locale) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: test.info().project.use.viewport ?? undefined,
  });
  const traffic = recordTraffic(context);
  const page = await context.newPage();
  await setLocaleCookie(page, locale);
  await signIn(page, user);
  return { context, page, traffic };
}

/** An Owner and an Editor with a shared trip. */
async function sharedTrip(locale: Locale, prefix: string) {
  const names = PEOPLE[locale];
  const [owner, editor] = await Promise.all([
    createUser({ prefix: `${prefix}-o`, displayName: names.owner, locale }),
    createUser({ prefix: `${prefix}-e`, displayName: names.editor, locale }),
  ]);
  const tripId = await seedTrip(owner.id, {
    name: unique("Galilee Camping Weekend"),
  });
  await addMember(tripId, editor.id);
  return { owner, editor, tripId };
}

for (const locale of ["en", "he"] as const) {
  const t = equipmentText(locale);
  const p = appText(locale, "personalEquipment");
  const tParticipants = appText(locale, "participants");
  const tTrip = appText(locale, "trip");
  const names = PEOPLE[locale];
  const items = ITEMS[locale];
  const status = (key: "not_ready" | "ready" | "packed") => t(`status.${key}`);
  const statusButton = (
    page: Page,
    item: string,
    now: "not_ready" | "ready" | "packed",
    next: "not_ready" | "ready" | "packed",
  ) =>
    page.getByRole("button", {
      name: p("row.statusButton", {
        item,
        status: status(now),
        next: status(next),
      }),
    });

  test.describe(`personal equipment (${locale})`, () => {
    test.beforeEach(async ({ page }) => {
      await setLocaleCookie(page, locale);
    });

    test("privacy sweep: the Owner browses every trip screen and the Editor's checklist is in no screen, payload or Realtime frame", async ({
      page,
      browser,
    }) => {
      // Two browsers, every trip screen and Realtime round trips.
      test.slow();
      const { owner, editor, tripId } = await sharedTrip(locale, "pe-sweep");
      const ids = await seedItems(tripId, [
        {
          name: items.tent,
          quantity: 1,
          shares: [[editor.id, 1, "not_ready"]],
        },
      ]);
      // A unique marker: plain "Passport" is a template item every member's
      // template preview legitimately contains (M6 plan).
      const secret = randomUUID();
      const secretItem = `Passport ${secret}`;
      const secretNote = `Visa page ${secret}`;
      // The Owner's own item proves the recorder sees what the app loads.
      const ownMarker = randomUUID();
      await seedPersonalItems(tripId, owner.id, [
        { name: `Headlamp ${ownMarker}` },
      ]);

      // The Editor adds the item, writes a note and changes its status in the UI.
      await signIn(page, editor);
      await page.goto(minePath(tripId));
      await page.getByLabel(p("quickAdd.label")).fill(secretItem);
      await page.getByLabel(p("quickAdd.label")).press("Enter");
      await expect(personalRow(page, secretItem)).toBeVisible();
      await openButton(page, secretItem).click();
      await sheet(page).getByLabel(t("details.notes")).fill(secretNote);
      await sheet(page)
        .getByRole("button", { name: p("sheet.save") })
        .click();
      await expect(toast(page, p("toast.saved"))).toBeVisible();
      await statusButton(page, secretItem, "not_ready", "ready").click();
      await expect(
        statusButton(page, secretItem, "ready", "packed"),
      ).toBeVisible();
      await expect
        .poll(async () => (await personalRows(tripId, editor.id))[secretItem])
        .toEqual({ quantity: 1, status: "ready", notes: secretNote });

      const owners = await secondBrowser(browser, owner, locale);
      const ownerPage = owners.page;
      const screens = [
        "/",
        `/trips/${tripId}`,
        equipmentPath(tripId),
        minePath(tripId),
        `/trips/${tripId}/tasks`,
        `/trips/${tripId}/map`,
        `/trips/${tripId}/participants`,
        `/trips/${tripId}/settings`,
      ];
      for (const screen of screens) {
        await ownerPage.goto(screen);
        await ownerPage.waitForLoadState("networkidle");
        expect(await ownerPage.content(), screen).not.toContain(secret);
      }

      // While the Owner watches the group list, the Editor changes their checklist
      // and their group share: only the group change reaches the Owner.
      await ownerPage.goto(equipmentPath(tripId));
      // Exact pill text: in Hebrew "מוכן" (Ready) is part of "לא מוכן" (Not ready).
      const tentState = (key: "not_ready" | "ready") =>
        groupRow(ownerPage, items.tent).getByText(t(`state.${key}`), {
          exact: true,
        });
      await expect(tentState("not_ready")).toBeVisible();
      await statusButton(page, secretItem, "ready", "packed").click();
      await statusButton(page, items.tent, "not_ready", "ready").click();
      await expect(tentState("ready")).toBeVisible(LIVE);
      expect((await getShares(ids[items.tent]))[editor.id].status).toBe(
        "ready",
      );
      expect((await personalRows(tripId, editor.id))[secretItem].status).toBe(
        "packed",
      );

      // The Owner's own Mine tab shows only the Owner's own item.
      await ownerPage.getByRole("tab", { name: t("tabs.mine") }).click();
      await expect(ownerPage.getByTestId("personal-item")).toHaveCount(1);
      await expect(
        personalRow(ownerPage, `Headlamp ${ownMarker}`),
      ).toBeVisible();

      // The deletion sheet counts the Owner's own list only; others' have no number.
      await ownerPage.goto(`/trips/${tripId}/settings`);
      await ownerPage
        .getByRole("button", { name: tTrip("settings.deleteButton") })
        .click();
      const deletion = confirmDialog(ownerPage);
      await expect(deletion).toContainText(
        tTrip("delete.lostShared", { groupItems: 1 }),
      );
      await expect(deletion).toContainText(
        tTrip("delete.lostMyChecklist", { count: 1 }),
      );
      await expect(deletion).toContainText(tTrip("delete.lostChecklists"));
      await expect(deletion).not.toContainText(secret);
      await ownerPage.keyboard.press("Escape");

      // The remove dialog shows no counts and no contents.
      await ownerPage.goto(`/trips/${tripId}/participants`);
      await ownerPage
        .getByRole("button", {
          name: tParticipants("manage", { name: names.editor }),
        })
        .click();
      await ownerPage
        .getByRole("menuitem", { name: tParticipants("remove") })
        .click();
      await expect(confirmDialog(ownerPage)).toContainText(
        tParticipants("removeDialog.body"),
      );
      expect(await confirmDialog(ownerPage).innerText()).not.toMatch(/\d/);
      await ownerPage.keyboard.press("Escape");
      await ownerPage.waitForLoadState("networkidle");
      expect(await ownerPage.content()).not.toContain(secret);

      const bodies = await owners.traffic.bodies();
      // The recorder works: it saw the Owner's own item and live traffic.
      expect(bodies.some((body) => body.includes(ownMarker))).toBe(true);
      expect(owners.traffic.frames.length).toBeGreaterThan(0);
      // Nothing of the Editor's checklist reached the Owner's browser.
      expect(bodies.filter((body) => body.includes(secret))).toEqual([]);
      expect(owners.traffic.urls.filter((url) => url.includes(secret))).toEqual(
        [],
      );
      expect(
        owners.traffic.frames.filter((frame) => frame.includes(secret)),
      ).toEqual([]);
      // Every checklist request the Owner's browser made asked for their own rows.
      const checklistRequests = owners.traffic.urls.filter((url) =>
        url.includes("/rest/v1/personal_items"),
      );
      for (const url of checklistRequests) {
        expect(url).toContain(`user_id=eq.${owner.id}`);
      }
      await owners.context.close();
    });

    test("checklist: tabs and the URL, quick add, cycle a status, edit in the sheet, delete; group items I'm bringing stay apart", async ({
      page,
    }) => {
      const { owner, tripId } = await sharedTrip(locale, "pe-list");
      const ids = await seedItems(tripId, [
        { name: items.tent, quantity: 2, shares: [[owner.id, 1, "not_ready"]] },
      ]);
      await signIn(page, owner);
      await page.goto(equipmentPath(tripId));

      // Group is the default tab (D54); the arrow keys follow the reading direction.
      const groupTab = page.getByRole("tab", { name: t("tabs.group") });
      const mineTab = page.getByRole("tab", { name: t("tabs.mine") });
      await expect(groupTab).toHaveAttribute("aria-selected", "true");
      await groupTab.focus();
      await page.keyboard.press(locale === "he" ? "ArrowLeft" : "ArrowRight");
      await expect(mineTab).toHaveAttribute("aria-selected", "true");
      await expect(mineTab).toBeFocused();
      await expect(page).toHaveURL(/\?tab=mine$/);
      await expect(page.getByTestId("privacy-note")).toHaveText(p("privacy"));
      await expect(
        page.getByRole("heading", { name: p("empty.title") }),
      ).toBeVisible();
      await expectNoViolations(page, "empty checklist");

      // Quick add keeps the field focused for the next item.
      const field = page.getByLabel(p("quickAdd.label"));
      await field.fill(items.sunscreen);
      await field.press("Enter");
      await expect(personalRow(page, items.sunscreen)).toBeVisible();
      await expect(toast(page, p("toast.added"))).toBeVisible();
      await expect(field).toBeFocused();
      await field.fill(items.socks);
      await page
        .getByRole("spinbutton", { name: p("quickAdd.quantity") })
        .fill("3");
      await page.getByRole("button", { name: p("quickAdd.submit") }).click();
      await expect(personalRow(page, items.socks)).toContainText(
        p("row.quantity", { count: 3 }),
      );
      await expect(
        page.getByText(p("progress.label", { packed: 0, total: 2 })).first(),
      ).toBeVisible();

      // The status pill moves the status on and saves it at once.
      await statusButton(page, items.sunscreen, "not_ready", "ready").click();
      await expect(
        statusButton(page, items.sunscreen, "ready", "packed"),
      ).toBeVisible();
      await expect
        .poll(
          async () => (await personalRows(tripId, owner.id))[items.sunscreen],
        )
        .toMatchObject({ status: "ready" });
      await expect(
        page.getByText(p("progress.ready", { count: 1 }), { exact: true }),
      ).toBeVisible();

      // The sheet edits the status and notes; focus returns to the row.
      await openButton(page, items.socks).click();
      await expect(sheet(page)).toContainText(p("sheet.description"));
      await expectNoViolations(page, "item sheet");
      // The radio itself is visually hidden; its label is the target.
      await sheet(page)
        .locator("label", {
          has: page.getByRole("radio", { name: status("packed") }),
        })
        .click();
      await expect(
        sheet(page).getByRole("radio", { name: status("packed") }),
      ).toBeChecked();
      await sheet(page).getByLabel(t("details.notes")).fill("Two pairs spare");
      await sheet(page)
        .getByRole("button", { name: p("sheet.save") })
        .click();
      await expect(toast(page, p("toast.saved"))).toBeVisible();
      await expect(sheet(page)).toHaveCount(0);
      await expect(openButton(page, items.socks)).toBeFocused();
      expect((await personalRows(tripId, owner.id))[items.socks]).toEqual({
        quantity: 3,
        status: "packed",
        notes: "Two pairs spare",
      });
      await expect(
        page.getByText(p("progress.label", { packed: 1, total: 2 })).first(),
      ).toBeVisible();

      // Group items I'm bringing have their own count and never join the progress.
      const bringing = page.getByTestId("bringing-item");
      await expect(bringing).toHaveCount(1);
      await expect(bringing).toContainText(items.tent);
      await expect(
        page.getByText(p("bringing.count", { packed: 0, count: 1 })),
      ).toBeVisible();
      await statusButton(page, items.tent, "not_ready", "ready").click();
      await expect
        .poll(async () => (await getShares(ids[items.tent]))[owner.id].status)
        .toBe("ready");
      await expect(
        page.getByText(p("progress.label", { packed: 1, total: 2 })).first(),
      ).toBeVisible();
      await expectNoViolations(page, "checklist with items");

      // Deleting asks first.
      await openButton(page, items.sunscreen).click();
      await sheet(page)
        .getByRole("button", { name: p("sheet.delete") })
        .click();
      await expectNoViolations(page, "delete item dialog");
      await confirmDialog(page)
        .getByRole("button", { name: p("deleteDialog.confirm"), exact: true })
        .click();
      await expect(toast(page, p("toast.deleted"))).toBeVisible();
      await expect(personalRow(page, items.sunscreen)).toHaveCount(0);
      expect(await personalNames(tripId, owner.id)).toEqual([items.socks]);

      // The tab survives a reload.
      await page.reload();
      await expect(mineTab).toHaveAttribute("aria-selected", "true");
      await expect(personalRow(page, items.socks)).toBeVisible();
    });

    test("a template from the empty Mine tab starts with group off and fills only the caller's checklist", async ({
      page,
    }) => {
      const { owner, editor, tripId } = await sharedTrip(locale, "pe-tpl");
      await signIn(page, editor);
      await page.goto(minePath(tripId));
      await page
        .getByRole("button", { name: t("templateDialog.open") })
        .click();
      await sheet(page).locator('[data-template="camping"]').click();
      await expect(
        sheet(page)
          .getByTestId("template-group")
          .getByRole("checkbox", { checked: true }),
      ).toHaveCount(0);
      await expect(
        sheet(page)
          .getByTestId("template-personal")
          .getByRole("heading", { name: t("templateDialog.personalTitle") }),
      ).toBeVisible();
      await expectNoViolations(page, "template from Mine");
      await sheet(page)
        .getByRole("button", { name: t("templateDialog.apply", { count: 11 }) })
        .click();
      await expect(
        toast(
          page,
          t("toast.templateAppliedPersonal", { added: 11, skipped: 0 }),
        ),
      ).toBeVisible();
      await expect(page.getByTestId("personal-item")).toHaveCount(11);
      // Template names are user content once added: never translated.
      await expect(personalRow(page, "Sleeping bag")).toBeVisible();
      expect(await personalNames(tripId, editor.id)).toHaveLength(11);
      expect(await personalNames(tripId, owner.id)).toEqual([]);
      expect(await itemNames(tripId)).toEqual([]);
    });

    test("leaving: the warning names the shares and the checklist count, and both go", async ({
      page,
    }) => {
      const { owner, editor, tripId } = await sharedTrip(locale, "pe-leave");
      const ids = await seedItems(tripId, [
        { name: items.tent, quantity: 2, shares: [[editor.id, 2, "packed"]] },
      ]);
      await seedPersonalItems(tripId, editor.id, [
        { name: items.sunscreen },
        { name: items.socks, quantity: 3 },
        { name: "Passport" },
      ]);
      await seedPersonalItems(tripId, owner.id, [{ name: items.sunscreen }]);
      await signIn(page, editor);
      await page.goto(`/trips/${tripId}/participants`);
      await page
        .getByRole("button", { name: tParticipants("leave.button") })
        .click();
      await expect(confirmDialog(page)).toContainText(
        tParticipants("leave.body", { count: 3 }),
      );
      await expectNoViolations(page, "leave dialog");
      await confirmDialog(page)
        .getByRole("button", { name: tParticipants("leave.confirm") })
        .click();
      await expect(page).toHaveURL(/\/$/);

      expect(await memberRole(tripId, editor.id)).toBeNull();
      expect(await personalNames(tripId, editor.id)).toEqual([]);
      expect(await getShares(ids[items.tent])).toEqual({});
      expect(await personalNames(tripId, owner.id)).toEqual([items.sunscreen]);
    });

    test("removing: the dialog shows no checklist counts or contents, never loads a checklist, and the database cascade deletes it", async ({
      page,
    }) => {
      const { owner, editor, tripId } = await sharedTrip(locale, "pe-remove");
      const secret = randomUUID();
      await seedPersonalItems(tripId, editor.id, [
        { name: `Passport ${secret}`, notes: `Visa page ${secret}` },
        { name: items.socks, quantity: 3 },
      ]);
      await seedPersonalItems(tripId, owner.id, [{ name: items.sunscreen }]);
      const traffic = recordTraffic(page.context());

      await signIn(page, owner);
      await page.goto(`/trips/${tripId}/participants`);
      await page
        .getByRole("button", {
          name: tParticipants("manage", { name: names.editor }),
        })
        .click();
      await page
        .getByRole("menuitem", { name: tParticipants("remove") })
        .click();
      const dialog = confirmDialog(page);
      await expect(dialog).toContainText(tParticipants("removeDialog.body"));
      expect(await dialog.innerText()).not.toMatch(/\d/);
      await expectNoViolations(page, "remove dialog");
      await dialog
        .getByRole("button", {
          name: tParticipants("removeDialog.confirm"),
          exact: true,
        })
        .click();
      await expect(
        toast(
          page,
          tParticipants.markup("removeDialog.done", { name: names.editor }),
        ),
      ).toBeVisible();

      expect(await memberRole(tripId, editor.id)).toBeNull();
      expect(await personalNames(tripId, editor.id)).toEqual([]);
      expect(await personalNames(tripId, owner.id)).toEqual([items.sunscreen]);
      const bodies = await traffic.bodies();
      expect(
        traffic.urls.filter((url) => url.includes("personal_items")),
      ).toEqual([]);
      expect(bodies.filter((body) => body.includes(secret))).toEqual([]);
    });
  });
}
