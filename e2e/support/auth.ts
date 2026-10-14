import { expect, type Page, test } from "@playwright/test";

import type { TestUser } from "./users";

export async function setLocaleCookie(page: Page, locale: "en" | "he") {
  await page.context().addCookies([
    {
      name: "NEXT_LOCALE",
      value: locale,
      url: test.info().project.use.baseURL!,
    },
  ]);
}

/** Signs in through the real form. Labels are matched in either language. */
export async function signIn(
  page: Page,
  user: Pick<TestUser, "email" | "password">,
  path = "/sign-in",
) {
  await page.goto(path);
  await page.getByLabel(/^(Email|אימייל)$/).fill(user.email);
  await page.getByLabel(/^(Password|סיסמה)$/).fill(user.password);
  await page.getByRole("button", { name: /^(Sign in|התחברות)$/ }).click();
  // Sign-in is a server action, an Auth round trip and a redirect: allow for a
  // loaded machine (parallel workers) instead of the 5 s default.
  await expect(page).not.toHaveURL(/\/sign-in/, { timeout: 15_000 });
}

/** Our form-level messages (Next.js also renders an empty role="alert" route announcer). */
export const formAlert = (page: Page) =>
  page.locator('[data-slot="form-alert"]');
