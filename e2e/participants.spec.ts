import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page, test } from "@playwright/test";

import { setLocaleCookie, signIn } from "./support/auth";
import { createExpiredInviteLink, createInviteLink } from "./support/invites";
import { onTestOrigin, waitForEmail } from "./support/mailpit";
import { addMember, memberRole, seedTrip } from "./support/trips";
import {
  createUser,
  findUserIdByEmail,
  TEST_PASSWORD,
  type TestUser,
  uniqueEmail,
} from "./support/users";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const TEXT = {
  en: {
    invite: "Invite people",
    create: "Create invite link",
    linkLabel: "Invite link",
    done: "Done",
    manage: (name: string) => `Manage ${name}`,
    makeOwner: "Make owner",
    remove: "Remove from trip",
    removeConfirm: "Remove",
    leave: "Leave trip",
    join: "Join trip",
    owner: "Owner",
    accessEnded: "You no longer have access to that trip.",
    left: "You left the trip.",
    notFound: "This trip isn't available",
  },
  he: {
    invite: "הזמנת משתתפים",
    create: "יצירת קישור הזמנה",
    linkLabel: "קישור ההזמנה",
    done: "סיום",
    manage: (name: string) => `ניהול ${name}`,
    makeOwner: "העברת הבעלות",
    remove: "הסרה מהטיול",
    removeConfirm: "הסרה",
    leave: "עזיבת הטיול",
    join: "הצטרפות לטיול",
    owner: "בעלים",
    accessEnded: "כבר אין לך גישה לטיול הזה.",
    left: "עזבת את הטיול.",
    notFound: "הטיול הזה לא זמין",
  },
} as const;
type Locale = keyof typeof TEXT;

const unique = (name: string) => `${name} ${randomUUID().slice(0, 6)}`;
const participantsPath = (tripId: string) => `/trips/${tripId}/participants`;
const list = (page: Page) => page.getByTestId("participants");
const dialog = (page: Page) => page.getByRole("alertdialog");

async function expectNoViolations(page: Page, label: string) {
  // After an in-app navigation Next.js streams the new <title> in separately.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(results.violations, label).toEqual([]);
}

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

/** The Owner creates a link through the UI and reads it from the sheet. */
async function createLinkInUi(page: Page, locale: Locale) {
  const text = TEXT[locale];
  await page.getByRole("button", { name: text.invite }).click();
  await page.getByRole("button", { name: text.create }).click();
  const field = page.getByRole("textbox", { name: text.linkLabel });
  await expect(field).toHaveValue(/\/invite\/[A-Za-z0-9_-]{43}$/);
  const url = await field.inputValue();
  return url;
}

for (const locale of ["en", "he"] as const) {
  const text = TEXT[locale];

  test.describe(`participants (${locale})`, () => {
    test.beforeEach(async ({ page }) => {
      await setLocaleCookie(page, locale);
    });

    test("invite, join, live update, remove: the removed user is sent away and loses all access", async ({
      page,
      browser,
    }) => {
      const owner = await createUser({
        prefix: "pt-owner",
        displayName: "Maya Cohen",
        locale,
      });
      const tripName = unique("Galilee Spring Hike");
      const tripId = await seedTrip(owner.id, { name: tripName });
      const guest = await createUser({
        prefix: "pt-guest",
        displayName: "Daniel Levi",
        locale,
      });

      await signIn(page, owner);
      await page.goto(participantsPath(tripId));
      await expect(list(page).getByRole("listitem")).toHaveCount(1);
      const url = await createLinkInUi(page, locale);
      await expectNoViolations(page, "invite sheet");
      await page.getByRole("button", { name: text.done }).click();

      // A second browser joins through the link while the Owner watches.
      const second = await secondBrowser(browser, guest, locale);
      await second.page.goto(
        onTestOrigin(url, test.info().project.use.baseURL!),
      );
      await second.page.getByRole("button", { name: text.join }).click();
      await expect(second.page).toHaveURL(new RegExp(`/trips/${tripId}$`));
      expect(await memberRole(tripId, guest.id)).toBe("editor");

      // The Owner's list updates live, without a reload.
      await expect(list(page).getByText("Daniel Levi")).toBeVisible();
      await expect(list(page).getByText(guest.email)).toBeVisible();
      await expectNoViolations(page, "owner participants");

      // The guest views the participants: names and roles, no email addresses.
      await second.page.goto(participantsPath(tripId));
      await expect(list(second.page).getByText("Maya Cohen")).toBeVisible();
      await expect(second.page.getByText(owner.email)).toHaveCount(0);
      await expect(
        second.page.getByRole("button", { name: text.invite }),
      ).toHaveCount(0);
      await expectNoViolations(second.page, "editor participants");

      // The Owner removes the guest, whose open page is sent away at once.
      await page
        .getByRole("button", { name: text.manage("Daniel Levi") })
        .click();
      await page.getByRole("menuitem", { name: text.remove }).click();
      await expectNoViolations(page, "remove dialog");
      await dialog(page)
        .getByRole("button", { name: text.removeConfirm, exact: true })
        .click();
      await expect(list(page).getByText("Daniel Levi")).toHaveCount(0);
      expect(await memberRole(tripId, guest.id)).toBeNull();

      await expect(second.page).not.toHaveURL(/\/trips\//);
      await expect(second.page.getByText(text.accessEnded)).toBeVisible();

      // Nothing about the trip is reachable any more.
      const response = await second.page.goto(participantsPath(tripId));
      expect(response?.status()).toBe(404);
      await expect(second.page.getByText(text.notFound)).toBeVisible();
      await expect(second.page.getByText(tripName)).toHaveCount(0);

      // Approved policy (D42): a still-valid link lets them back in.
      await second.page.goto(
        onTestOrigin(url, test.info().project.use.baseURL!),
      );
      await second.page.getByRole("button", { name: text.join }).click();
      await expect(second.page).toHaveURL(new RegExp(`/trips/${tripId}$`));
      expect(await memberRole(tripId, guest.id)).toBe("editor");
      await second.context.close();
    });

    test("an ownership transfer leaves exactly one Owner and updates both screens live", async ({
      page,
      browser,
    }) => {
      const owner = await createUser({
        prefix: "pt-old",
        displayName: "Noa Ben-David",
        locale,
      });
      const heir = await createUser({
        prefix: "pt-heir",
        displayName: "Yonatan Mizrahi",
        locale,
      });
      const tripId = await seedTrip(owner.id, { name: unique("Handover") });
      await addMember(tripId, heir.id);

      await signIn(page, owner);
      await page.goto(participantsPath(tripId));
      const second = await secondBrowser(browser, heir, locale);
      await second.page.goto(participantsPath(tripId));
      await expect(
        second.page.getByRole("button", { name: text.invite }),
      ).toHaveCount(0);

      await page
        .getByRole("button", { name: text.manage("Yonatan Mizrahi") })
        .click();
      await page.getByRole("menuitem", { name: text.makeOwner }).click();
      await expect(dialog(page)).toContainText("Yonatan Mizrahi");
      await expectNoViolations(page, "transfer dialog");
      await dialog(page).getByRole("button", { name: text.makeOwner }).click();

      // The new Owner gets the Owner controls, the old one loses them, live.
      await expect(
        second.page.getByRole("button", { name: text.invite }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: text.invite })).toHaveCount(
        0,
      );
      await expect(
        page.getByRole("button", { name: text.leave }),
      ).toBeVisible();
      expect(await memberRole(tripId, heir.id)).toBe("owner");
      expect(await memberRole(tripId, owner.id)).toBe("editor");
      await second.context.close();
    });

    test("an Editor leaves after the warning and is taken to their trips", async ({
      page,
    }) => {
      const owner = await createUser({ prefix: "pt-host", locale });
      const editor = await createUser({ prefix: "pt-leaver", locale });
      const tripId = await seedTrip(owner.id, { name: unique("Short Stay") });
      await addMember(tripId, editor.id);

      await signIn(page, editor);
      await page.goto(participantsPath(tripId));
      await page.getByRole("button", { name: text.leave }).click();
      await expectNoViolations(page, "leave dialog");
      await dialog(page).getByRole("button", { name: text.leave }).click();

      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByText(text.left)).toBeVisible();
      await expect(page.getByText(text.accessEnded)).toHaveCount(0);
      expect(await memberRole(tripId, editor.id)).toBeNull();
    });
  });
}

test.describe("participants: connectivity, cleanup and links", () => {
  test("after being offline, the participant list catches up without a reload", async ({
    page,
    context,
  }) => {
    const owner = await createUser({ prefix: "pt-net-owner" });
    const viewer = await createUser({ prefix: "pt-net-viewer" });
    const tripId = await seedTrip(owner.id, { name: unique("Patchy Signal") });
    await addMember(tripId, viewer.id);

    await signIn(page, viewer);
    await page.goto(participantsPath(tripId));
    await expect(list(page).getByRole("listitem")).toHaveCount(2);

    await context.setOffline(true);
    const late = await createUser({
      prefix: "pt-net-late",
      displayName: "Shira Golan",
    });
    const link = await createInviteLink(owner, tripId);
    const { createClient } = await import("@supabase/supabase-js");
    const lateClient = createClient(
      process.env.SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false } },
    );
    await lateClient.auth.signInWithPassword(late);
    await lateClient.rpc("accept_invite", { p_token: link.token });
    await context.setOffline(false);

    await expect(list(page).getByText("Shira Golan")).toBeVisible({
      timeout: 15_000,
    });
  });

  test("switching trips in the app leaves the old trip's channels, and leaving the trip area leaves the rest", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "pt-switch" });
    const firstName = unique("First Trip");
    const secondName = unique("Second Trip");
    const first = await seedTrip(user.id, { name: firstName });
    const second = await seedTrip(user.id, { name: secondName });
    const sent: string[] = [];
    page.on("websocket", (socket) => {
      socket.on("framesent", (frame) => {
        if (typeof frame.payload === "string") sent.push(frame.payload);
      });
    });
    const frames = (event: string, topic: string) =>
      sent.filter(
        (frame) =>
          frame.includes(`"realtime:${topic}"`) && frame.includes(`"${event}"`),
      ).length;

    await signIn(page, user);
    await page.goto(participantsPath(first));
    await expect
      .poll(() => frames("phx_join", `trip:${first}`))
      .toBeGreaterThan(0);
    await expect
      .poll(() => frames("phx_join", `user:${user.id}`))
      .toBeGreaterThan(0);

    // In-app navigation (no page load): back to the trips, then the other trip.
    await page
      .getByRole("link", { name: /My trips/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/$/);
    await expect
      .poll(() => frames("phx_leave", `trip:${first}`))
      .toBeGreaterThan(0);
    await page.getByRole("link", { name: secondName }).first().click();
    await expect(page).toHaveURL(new RegExp(`/trips/${second}$`));
    await expect
      .poll(() => frames("phx_join", `trip:${second}`))
      .toBeGreaterThan(0);

    // Leaving the trip area (as before signing out) leaves both channels.
    await page.getByRole("link", { name: "Settings" }).first().click();
    await expect
      .poll(() => frames("phx_leave", `trip:${second}`))
      .toBeGreaterThan(0);
    await expect
      .poll(() => frames("phx_leave", `user:${user.id}`))
      .toBeGreaterThanOrEqual(2);
  });

  test("an expired link cannot be used", async ({ page }) => {
    const owner = await createUser({ prefix: "pt-exp-owner" });
    const tripId = await seedTrip(owner.id, { name: unique("Last Season") });
    const link = await createExpiredInviteLink(tripId, owner.id);
    const visitor = await createUser({ prefix: "pt-exp-visitor" });

    await signIn(page, visitor);
    await page.goto(link.path);
    await page.getByRole("button", { name: "Join trip" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "This invite link isn't valid",
    );
    expect(await memberRole(tripId, visitor.id)).toBeNull();
  });
});

test.describe("inviting someone without an account @desktop-only", () => {
  test("the Owner shares a link; the guest signs up, confirms, onboards and joins; the Owner sees it live", async ({
    page,
    browser,
  }) => {
    const owner = await createUser({
      prefix: "pt-new-owner",
      displayName: "Michal Avraham",
    });
    const tripId = await seedTrip(owner.id, { name: unique("Desert Stars") });
    await signIn(page, owner);
    await page.goto(participantsPath(tripId));
    const url = await createLinkInUi(page, "en");
    await page.getByRole("button", { name: "Done" }).click();

    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
    });
    const guest = await context.newPage();
    const email = uniqueEmail("pt-new-guest");
    await guest.goto(onTestOrigin(url, test.info().project.use.baseURL!));
    await guest.getByRole("link", { name: "Create an account" }).click();
    await guest.getByLabel("Email").fill(email);
    await guest.getByLabel("Password").fill(TEST_PASSWORD);
    await guest.getByRole("button", { name: "Create account" }).click();
    const message = await waitForEmail(email);
    await guest.goto(
      onTestOrigin(message.link, test.info().project.use.baseURL!),
    );
    await guest.getByRole("button", { name: "Continue" }).click();
    await guest.getByLabel("Display name").fill("Omer Shapira");
    await guest.getByRole("button", { name: "Get started" }).click();
    await expect(guest).toHaveURL(/\/invite$/);
    await guest.getByRole("button", { name: "Join trip" }).click();
    await expect(guest).toHaveURL(new RegExp(`/trips/${tripId}$`));

    await expect(list(page).getByText("Omer Shapira")).toBeVisible();
    expect(await memberRole(tripId, await findUserIdByEmail(email))).toBe(
      "editor",
    );
    await context.close();
  });
});
