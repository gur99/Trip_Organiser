import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { setLocaleCookie, signIn } from "./support/auth";
import { createInviteLink, revokeInviteLink } from "./support/invites";
import { onTestOrigin, waitForEmail } from "./support/mailpit";
import { memberRole, seedTrip } from "./support/trips";
import {
  createUser,
  findUserIdByEmail,
  TEST_PASSWORD,
  uniqueEmail,
} from "./support/users";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const TEXT = {
  en: {
    guestTitle: "You're invited to a trip",
    signIn: "Sign in",
    joinTitle: "Join this trip?",
    join: "Join trip",
    notNow: "Not now",
    joined: "You joined the trip.",
    invalidTitle: "This invite link isn't valid",
  },
  he: {
    guestTitle: "הוזמנת לטיול",
    signIn: "התחברות",
    joinTitle: "להצטרף לטיול?",
    join: "הצטרפות לטיול",
    notNow: "לא עכשיו",
    joined: "הצטרפת לטיול.",
    invalidTitle: "קישור ההזמנה אינו תקף",
  },
} as const;

const unique = (name: string) => `${name} ${randomUUID().slice(0, 6)}`;
const heading = (page: Page) => page.getByRole("heading", { level: 1 });

async function expectNoViolations(page: Page, label: string) {
  // After an in-app navigation Next.js streams the new <title> in separately.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(results.violations, label).toEqual([]);
}

/** Records every request after the first, to prove the token never travels again. */
function recordLaterRequests(page: Page) {
  const requests: { url: string; referer: string }[] = [];
  let first = true;
  page.on("request", (request) => {
    if (first) {
      first = false;
      return;
    }
    requests.push({
      url: request.url(),
      referer: request.headers()["referer"] ?? "",
    });
  });
  return requests;
}

for (const locale of ["en", "he"] as const) {
  const text = TEXT[locale];

  test.describe(`invitations (${locale})`, () => {
    test.beforeEach(async ({ page }) => {
      await setLocaleCookie(page, locale);
    });

    test("a signed-out visitor: the token leaves the URL, then sign in and join as an Editor", async ({
      page,
    }) => {
      const owner = await createUser({ prefix: "inv-owner", locale });
      const tripName = unique("Galilee Spring Hike");
      const tripId = await seedTrip(owner.id, { name: tripName });
      const link = await createInviteLink(owner, tripId);
      const joiner = await createUser({
        prefix: "inv-joiner",
        displayName: "Dana Levi",
        locale,
      });

      const later = recordLaterRequests(page);
      await page.goto(link.path);

      // The token is gone from the address bar, the page and later requests.
      await expect(page).toHaveURL(/\/invite$/);
      expect(await page.content()).not.toContain(link.token);
      expect(await page.evaluate(() => document.cookie)).not.toContain(
        link.token,
      );
      const stored = (await page.context().cookies()).find(
        (cookie) => cookie.value === link.token,
      );
      expect(stored?.httpOnly).toBe(true);
      expect(stored?.sameSite).toBe("Lax");
      await expect(
        page.locator('meta[name="referrer"][content="no-referrer"]'),
      ).toHaveCount(1);

      // Generic text only: nothing about the trip before joining.
      await expect(heading(page)).toHaveText(text.guestTitle);
      await expect(page.getByText(tripName)).toHaveCount(0);
      await expectNoViolations(page, "guest invitation");

      await page.getByRole("link", { name: text.signIn }).click();
      await expect(page).toHaveURL(/\/sign-in\?next=%2Finvite$/);
      await signIn(page, joiner, "/sign-in?next=%2Finvite");

      await expect(page).toHaveURL(/\/invite$/);
      await expect(heading(page)).toHaveText(text.joinTitle);
      await expect(page.getByText(tripName)).toHaveCount(0);
      await expectNoViolations(page, "join invitation");

      await page.getByRole("button", { name: text.join }).click();
      await expect(page).toHaveURL(new RegExp(`/trips/${tripId}$`));
      await expect(page.getByText(text.joined)).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 1, name: tripName }),
      ).toBeVisible();
      expect(await memberRole(tripId, joiner.id)).toBe("editor");

      // The cookie is gone once used.
      expect(
        (await page.context().cookies()).some(
          (cookie) => cookie.value === link.token,
        ),
      ).toBe(false);
      for (const request of later) {
        expect(request.url).not.toContain(link.token);
        expect(request.referer).not.toContain(link.token);
      }
    });

    test("revoked and malformed links fail with the same generic message", async ({
      page,
    }) => {
      const owner = await createUser({ prefix: "inv-owner", locale });
      const tripId = await seedTrip(owner.id, { name: unique("Old Plans") });
      const link = await createInviteLink(owner, tripId);
      await revokeInviteLink(owner, link.id);
      const joiner = await createUser({ prefix: "inv-late", locale });
      await signIn(page, joiner);

      // A revoked link looks like any other until the user tries to join.
      await page.goto(link.path);
      await expect(heading(page)).toHaveText(text.joinTitle);
      await page.getByRole("button", { name: text.join }).click();
      // Clearing the cookie re-renders the page with the generic message.
      await expect(heading(page)).toHaveText(text.invalidTitle);
      expect(await memberRole(tripId, joiner.id)).toBeNull();
      await expectNoViolations(page, "invalid after join");

      await page.goto("/invite/not-a-real-token");
      await expect(page).toHaveURL(/\/invite$/);
      await expect(heading(page)).toHaveText(text.invalidTitle);
    });

    test("Not now forgets the invitation in this browser", async ({ page }) => {
      const owner = await createUser({ prefix: "inv-owner", locale });
      const tripId = await seedTrip(owner.id, { name: unique("Maybe Later") });
      const link = await createInviteLink(owner, tripId);
      const visitor = await createUser({ prefix: "inv-maybe", locale });
      await signIn(page, visitor);

      await page.goto(link.path);
      await page.getByRole("button", { name: text.notNow }).click();
      await expect(page).not.toHaveURL(/\/invite/);
      expect(await memberRole(tripId, visitor.id)).toBeNull();

      await page.goto("/invite");
      await expect(heading(page)).toHaveText(text.invalidTitle);
    });
  });
}

test.describe("a new account from an invitation @desktop-only", () => {
  test("sign up, confirm by email and onboard, then return to the invitation", async ({
    page,
  }) => {
    const owner = await createUser({ prefix: "inv-owner" });
    const tripName = unique("Desert Stars");
    const tripId = await seedTrip(owner.id, { name: tripName });
    const link = await createInviteLink(owner, tripId);
    const email = uniqueEmail("inv-signup");

    await page.goto(link.path);
    await page.getByRole("link", { name: "Create an account" }).click();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("status")).toContainText("Check your email");

    const message = await waitForEmail(email);
    await page.goto(
      onTestOrigin(message.link, test.info().project.use.baseURL!),
    );
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await page.getByLabel("Display name").fill("Yael Barak");
    await page.getByRole("button", { name: "Get started" }).click();

    await expect(page).toHaveURL(/\/invite$/);
    await page.getByRole("button", { name: "Join trip" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: tripName }),
    ).toBeVisible();
    expect(await memberRole(tripId, await findUserIdByEmail(email))).toBe(
      "editor",
    );
  });
});
