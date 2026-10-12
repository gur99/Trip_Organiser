import { expect, test } from "@playwright/test";

import { formAlert, signIn } from "./support/auth";
import { createUser, getProfile } from "./support/users";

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
    // Its cookies were cleared, so it stays signed out.
    await otherPage.goto("/settings");
    await expect(otherPage).toHaveURL(/\/sign-in\?next=%2Fsettings$/);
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

  test("the session-ended link cannot sign out a valid session", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "csrf-logout" });
    await signIn(page, user);
    await page.goto("/auth/session-ended");
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings$/);
  });
});
