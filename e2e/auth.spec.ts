import { expect, test } from "@playwright/test";

import { formAlert, setLocaleCookie, signIn } from "./support/auth";
import { onTestOrigin, waitForEmail } from "./support/mailpit";
import {
  createUser,
  findUserIdByEmail,
  getProfile,
  TEST_PASSWORD,
  uniqueEmail,
} from "./support/users";

const baseURL = () => test.info().project.use.baseURL!;

test.describe("sign-up and email confirmation @desktop-only", () => {
  test("English: sign up, confirm by email, onboard, land in the app", async ({
    page,
  }) => {
    const email = uniqueEmail("signup-en");

    await page.goto("/sign-up");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("status")).toContainText("Check your email");

    const message = await waitForEmail(email);
    expect(message.subject).toBe("Confirm your email · Trip Organizer");
    expect(message.html).toContain('lang="en"');

    await page.goto(onTestOrigin(message.link, baseURL()));
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page).toHaveURL(/\/onboarding$/);
    await page.getByLabel("Display name").fill("Noa Explorer");
    await page.getByRole("button", { name: "Get started" }).click();

    await expect(page).toHaveURL(`${baseURL()}/`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "My trips",
    );
    await expect(
      page.getByRole("link", { name: "Account settings for Noa Explorer" }),
    ).toBeVisible();

    const profile = await getProfile(await findUserIdByEmail(email));
    expect(profile.display_name).toBe("Noa Explorer");
    expect(profile.preferred_locale).toBe("en");
    expect(profile.onboarded_at).not.toBeNull();
  });

  test("Hebrew: the email, onboarding and app are Hebrew/RTL and the choice is saved", async ({
    page,
  }) => {
    const email = uniqueEmail("signup-he");
    await setLocaleCookie(page, "he");

    await page.goto("/sign-up");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.getByLabel("אימייל").fill(email);
    await page.getByLabel("סיסמה").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "יצירת חשבון" }).click();
    await expect(page.getByRole("status")).toContainText("בדקו את תיבת הדואר");
    // The email address keeps its own (LTR) direction inside the Hebrew sentence.
    await expect(page.getByRole("status").locator("bdi")).toHaveText(email);

    const message = await waitForEmail(email);
    expect(message.subject).toBe("אישור כתובת האימייל · מארגן טיולים");
    expect(message.html).toContain('dir="rtl"');

    await page.goto(onTestOrigin(message.link, baseURL()));
    await page.getByRole("button", { name: "המשך" }).click();

    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.getByLabel("שם תצוגה").fill("נועה");
    await page.getByRole("button", { name: "בואו נתחיל" }).click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "הטיולים שלי",
    );
    expect(
      (await getProfile(await findUserIdByEmail(email))).preferred_locale,
    ).toBe("he");
  });

  test("a used or tampered confirmation link shows a clear error", async ({
    page,
  }) => {
    await page.goto(
      "/auth/confirm?token_hash=pkce_not-a-real-token&type=email&next=%2Fonboarding",
    );
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(formAlert(page)).toContainText("invalid or has expired");
  });

  test("an unconfirmed account cannot sign in and can request a new link", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "unconfirmed", confirmed: false });

    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(formAlert(page)).toContainText(
      "confirm your email address first",
    );

    await page
      .getByRole("button", { name: "Resend confirmation email" })
      .click();
    await expect(formAlert(page).last()).toHaveText(
      "If the account is waiting for confirmation, we sent a new link.",
    );
    await waitForEmail(user.email);

    // Asking again right away is throttled by Auth, and the user is told so.
    await page
      .getByRole("button", { name: "Resend confirmation email" })
      .click();
    await expect(formAlert(page).last()).toHaveText(
      "Too many attempts. Please wait a few minutes and try again.",
    );
  });

  test("signing up with an existing address looks the same (no account enumeration)", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "existing" });
    await page.goto("/sign-up");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("status")).toContainText("Check your email");
  });
});

test.describe("sign-in", () => {
  test("wrong password shows a localized error and keeps the email", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "wrong-pass" });

    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(formAlert(page)).toHaveText(
      "The email or password is incorrect.",
    );
    await expect(page.getByLabel("Email")).toHaveValue(user.email);
    await expect(page.getByLabel("Password")).toHaveValue("");

    await page.getByRole("button", { name: "עברית" }).click();
    await page.getByLabel("אימייל").fill(user.email);
    await page.getByLabel("סיסמה").fill("still-wrong");
    await page.getByRole("button", { name: "התחברות" }).click();
    await expect(formAlert(page)).toHaveText("האימייל או הסיסמה שגויים.");
  });

  test("invalid input is reported per field, in the user's language", async ({
    page,
  }) => {
    await setLocaleCookie(page, "he");
    await page.goto("/sign-in");
    await page.getByLabel("אימייל").fill("not-an-email");
    await page.getByRole("button", { name: "התחברות" }).click();
    await expect(page.getByLabel("אימייל")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(page.getByText("הזינו כתובת אימייל תקינה.")).toBeVisible();
    await expect(page.getByText("הזינו סיסמה.")).toBeVisible();
  });

  test("protected pages redirect to sign-in and return afterwards", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "deep-link" });
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fsettings$/);

    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseURL()}/settings`);
  });

  for (const target of [
    "https://evil.example/steal",
    "//evil.example",
    "/\\evil.example",
  ]) {
    test(`an unsafe next parameter (${target}) cannot redirect off-site`, async ({
      page,
    }) => {
      const user = await createUser({ prefix: "open-redirect" });
      await signIn(page, user, `/sign-in?next=${encodeURIComponent(target)}`);
      await expect(page).toHaveURL(`${baseURL()}/`);
    });
  }

  test("signed-in users are sent away from the auth pages", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "guest-only" });
    await signIn(page, user);
    for (const path of ["/sign-in", "/sign-up", "/forgot-password"]) {
      await page.goto(path);
      await expect(page).toHaveURL(`${baseURL()}/`);
    }
  });

  test("users who have not finished onboarding are sent to onboarding", async ({
    page,
  }) => {
    const user = await createUser({
      prefix: "not-onboarded",
      onboarded: false,
    });
    await signIn(page, user);
    await expect(page).toHaveURL(/\/onboarding$/);
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/onboarding$/);
  });

  test("signing out ends access to the app", async ({ page }) => {
    const user = await createUser({ prefix: "sign-out" });
    await signIn(page, user);
    await page.goto("/settings");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in$/);

    await page.goto("/");
    await expect(page).toHaveURL(/\/sign-in$/);
  });
});

test.describe("language preference", () => {
  test("follows the user to a new device and survives sign-out", async ({
    browser,
  }) => {
    const user = await createUser({ prefix: "multi-device", locale: "en" });

    // Device 1: switch to Hebrew while signed in.
    const deviceOne = await browser.newContext();
    const pageOne = await deviceOne.newPage();
    await signIn(pageOne, user);
    await pageOne.getByRole("button", { name: "עברית" }).first().click();
    await expect(pageOne.locator("html")).toHaveAttribute("dir", "rtl");
    expect((await getProfile(user.id)).preferred_locale).toBe("he");

    // Sign-out keeps Hebrew on this device.
    await pageOne.goto("/settings");
    await pageOne.getByRole("button", { name: "התנתקות" }).click();
    await expect(pageOne).toHaveURL(/\/sign-in$/);
    await expect(pageOne.locator("html")).toHaveAttribute("lang", "he");
    await deviceOne.close();

    // Device 2: a fresh browser starts in English, then follows the saved preference.
    const deviceTwo = await browser.newContext();
    const pageTwo = await deviceTwo.newPage();
    await pageTwo.goto("/sign-in");
    await expect(pageTwo.locator("html")).toHaveAttribute("lang", "en");
    await signIn(pageTwo, user);
    await expect(pageTwo.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(pageTwo.getByRole("heading", { level: 1 })).toHaveText(
      "הטיולים שלי",
    );
    await deviceTwo.close();
  });

  test("each user sees their own language on a shared device", async ({
    page,
  }) => {
    const hebrewUser = await createUser({ prefix: "shared-he", locale: "he" });
    const englishUser = await createUser({ prefix: "shared-en", locale: "en" });

    await signIn(page, hebrewUser);
    await expect(page.locator("html")).toHaveAttribute("lang", "he");
    await page.goto("/settings");
    await page.getByRole("button", { name: "התנתקות" }).click();
    await expect(page).toHaveURL(/\/sign-in$/);

    await signIn(page, englishUser);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("a choice made before signing in is saved for a user who never chose", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "pre-choice", locale: null });
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "עברית" }).click();
    await signIn(page, user);
    await expect(page.locator("html")).toHaveAttribute("lang", "he");
    expect((await getProfile(user.id)).preferred_locale).toBe("he");
  });
});

test.describe("password reset @desktop-only", () => {
  test("resets the password through the emailed link and signs out every device", async ({
    page,
    browser,
  }) => {
    const user = await createUser({ prefix: "reset", locale: "he" });

    // Another device is signed in before the reset.
    const otherDevice = await browser.newContext();
    const otherPage = await otherDevice.newPage();
    await signIn(otherPage, user);

    await setLocaleCookie(page, "he");
    await page.goto("/forgot-password");
    await page.getByLabel("אימייל").fill(user.email);
    await page.getByRole("button", { name: "שליחת קישור לאיפוס" }).click();
    await expect(page.getByRole("status")).toContainText("אם קיים חשבון");

    const message = await waitForEmail(user.email);
    expect(message.subject).toBe("איפוס סיסמה · מארגן טיולים");

    await page.goto(onTestOrigin(message.link, baseURL()));
    await page.getByRole("button", { name: "המשך" }).click();
    await expect(page).toHaveURL(/\/reset-password$/);

    const newPassword = "A-brand-new-password-2!";
    await page.getByLabel("סיסמה חדשה", { exact: true }).fill(newPassword);
    await page.getByLabel("אימות הסיסמה החדשה").fill("different-password-1!");
    await page.getByRole("button", { name: "עדכון הסיסמה" }).click();
    await expect(page.getByText("הסיסמאות אינן תואמות.")).toBeVisible();

    await page.getByLabel("סיסמה חדשה", { exact: true }).fill(newPassword);
    await page.getByLabel("אימות הסיסמה החדשה").fill(newPassword);
    await page.getByRole("button", { name: "עדכון הסיסמה" }).click();

    // This device is signed out too, with a clear explanation.
    await expect(page).toHaveURL(/\/sign-in\?reason=password-changed$/);
    await expect(formAlert(page)).toContainText("נותק בכל המכשירים");
    await page.goto("/");
    await expect(page).toHaveURL(/\/sign-in$/);

    // The other device is rejected on its next request.
    await otherPage.goto("/settings");
    await expect(otherPage).toHaveURL(/\/sign-in\?reason=session-ended$/);
    await otherDevice.close();

    // A "password changed" security notice is sent in the user's language.
    const notice = await waitForEmail(user.email, { count: 2 });
    expect(notice.subject).toBe("הסיסמה שלך שונתה · מארגן טיולים");

    // The old password no longer works; the new one does.
    await page.getByLabel("אימייל").fill(user.email);
    await page.getByLabel("סיסמה").fill(user.password);
    await page.getByRole("button", { name: "התחברות" }).click();
    await expect(formAlert(page)).toContainText("האימייל או הסיסמה שגויים");
    await signIn(page, { email: user.email, password: newPassword });
  });

  test("an unknown address gets the same answer (no account enumeration)", async ({
    page,
  }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(uniqueEmail("nobody"));
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("status")).toContainText(
      "If an account exists",
    );
  });

  test("the reset page without a valid link explains what to do", async ({
    page,
  }) => {
    await page.goto("/reset-password");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "This link has expired",
    );
    await expect(
      page.getByRole("link", { name: "Request a new link" }),
    ).toBeVisible();
  });
});
