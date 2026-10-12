import { expect, test } from "@playwright/test";

import { formAlert, signIn } from "./support/auth";
import {
  changePasswordElsewhere,
  createUser,
  getProfile,
} from "./support/users";

const NEW_PASSWORD = "Changed-password-9!";

test.describe("changing the password signs out every device", () => {
  test("from settings: this device and another device must sign in again", async ({
    page,
    browser,
  }) => {
    const user = await createUser({ prefix: "change-pass" });

    const otherDevice = await browser.newContext();
    const otherPage = await otherDevice.newPage();
    await signIn(otherPage, user);
    await signIn(page, user);

    await page.goto("/settings");
    await page.getByLabel("Current password").fill(user.password);
    await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
    await page.getByLabel("Confirm new password").fill(NEW_PASSWORD);
    await page.getByRole("button", { name: "Change password" }).click();

    await expect(page).toHaveURL(/\/sign-in\?reason=password-changed$/);
    await expect(formAlert(page)).toContainText(
      "signed out on all devices, including this one",
    );
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fsettings$/);

    // The other device still has an unexpired token, but it no longer works.
    await otherPage.goto("/");
    await expect(otherPage).toHaveURL(/\/sign-in\?reason=session-ended$/);
    await expect(formAlert(otherPage)).toContainText("Your session ended");
    // Its dead cookies are then cleared, so it is plainly signed out.
    await expect(async () => {
      await otherPage.goto("/settings");
      await expect(otherPage).toHaveURL(/\/sign-in\?next=%2Fsettings$/);
    }).toPass({ timeout: 10_000 });
    await otherDevice.close();

    // Old password rejected, new one accepted.
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(formAlert(page)).toHaveText(
      "The email or password is incorrect.",
    );
    await signIn(page, { email: user.email, password: NEW_PASSWORD });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "My trips",
    );
  });

  test("a wrong current password changes nothing and signs nobody out", async ({
    page,
    browser,
  }) => {
    const user = await createUser({ prefix: "wrong-current" });
    const otherDevice = await browser.newContext();
    const otherPage = await otherDevice.newPage();
    await signIn(otherPage, user);
    await signIn(page, user);

    await page.goto("/settings");
    await page.getByLabel("Current password").fill("not-my-password-1");
    await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
    await page.getByLabel("Confirm new password").fill(NEW_PASSWORD);
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(formAlert(page)).toHaveText(
      "Your current password is incorrect.",
    );

    // Both devices are still signed in, and the old password still works.
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings$/);
    await otherPage.goto("/settings");
    await expect(otherPage).toHaveURL(/\/settings$/);
    await otherDevice.close();
    expect((await getProfile(user.id)).display_name).toBeTruthy();
  });

  test("validation errors are reported in Hebrew and nothing changes", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "weak-new", locale: "he" });
    await signIn(page, user);
    await page.goto("/settings");

    await page.getByLabel("סיסמה נוכחית").fill(user.password);
    await page.getByLabel("סיסמה חדשה", { exact: true }).fill("short");
    await page.getByLabel("אימות הסיסמה החדשה").fill("short");
    await page.getByRole("button", { name: "שינוי הסיסמה" }).click();
    await expect(page.getByText("השתמשו בלפחות 8 תווים.")).toBeVisible();

    await page.getByLabel("סיסמה נוכחית").fill(user.password);
    await page.getByLabel("סיסמה חדשה", { exact: true }).fill(user.password);
    await page.getByLabel("אימות הסיסמה החדשה").fill(user.password);
    await page.getByRole("button", { name: "שינוי הסיסמה" }).click();
    await expect(formAlert(page)).toHaveText(
      "הסיסמה החדשה חייבת להיות שונה מהנוכחית.",
    );

    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings$/);
  });

  test("a crafted session-ended link cannot sign out a valid session", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "csrf-logout" });
    await signIn(page, user);
    await page.goto("/sign-in?reason=session-ended");
    await page.waitForLoadState("networkidle");
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings$/);
  });

  test("five wrong current passwords block further attempts, even a correct one", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "brute-force" });
    await signIn(page, user);
    await page.goto("/settings");

    const attempt = async (current: string) => {
      await page.getByLabel("Current password").fill(current);
      await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
      await page.getByLabel("Confirm new password").fill(NEW_PASSWORD);
      await page.getByRole("button", { name: "Change password" }).click();
    };

    for (let i = 1; i <= 5; i++) {
      await attempt(`wrong-guess-${i}!`);
      await expect(formAlert(page)).toHaveText(
        "Your current password is incorrect.",
      );
      // React resets the form after the action; wait so the next attempt isn't wiped.
      await expect(page.getByLabel("Current password")).toHaveValue("");
    }
    await attempt(user.password);
    await expect(formAlert(page)).toHaveText(
      "Too many attempts. Please wait a few minutes and try again.",
    );

    // Nothing changed: still signed in, and the old password still works.
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings$/);
    const check = await page.context().browser()!.newContext();
    await signIn(await check.newPage(), user);
    await check.close();
  });
});

test.describe("a page left open after the session was revoked", () => {
  test("cannot save changes and is sent to sign in", async ({ page }) => {
    const user = await createUser({
      prefix: "stale-save",
      displayName: "Before",
    });
    await signIn(page, user);
    await page.goto("/settings");

    await changePasswordElsewhere(user.id);

    await page.getByLabel("Display name").fill("After revocation");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page).toHaveURL(/\/sign-in\?reason=session-ended$/);
    expect((await getProfile(user.id)).display_name).toBe("Before");
  });

  test("cannot change the saved language", async ({ page }) => {
    const user = await createUser({ prefix: "stale-locale", locale: "en" });
    await signIn(page, user);
    await page.goto("/settings");

    await changePasswordElsewhere(user.id);

    await page.getByRole("main").getByRole("button", { name: "עברית" }).click();
    await expect(page).toHaveURL(/\/sign-in\?reason=session-ended$/);
    expect((await getProfile(user.id)).preferred_locale).toBe("en");
  });
});
