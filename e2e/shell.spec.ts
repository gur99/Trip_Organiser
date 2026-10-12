import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { setLocaleCookie, signIn } from "./support/auth";
import { createUser } from "./support/users";

test.describe("default language", () => {
  // The browser says Hebrew, but the product starts in English until the user chooses.
  test.use({ locale: "he-IL" });

  test("starts in English/LTR even when the browser prefers Hebrew", async ({
    page,
  }) => {
    await page.goto("/sign-in");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  });
});

test.describe("signed-in shell", () => {
  test.beforeEach(async ({ page }) => {
    const user = await createUser({ prefix: "shell", locale: "en" });
    await signIn(page, user);
  });

  test("switching to Hebrew flips the direction, persists, and is server-rendered", async ({
    page,
  }) => {
    await page.goto("/");
    const html = page.locator("html");

    await page.getByRole("button", { name: "עברית" }).first().click();
    await expect(html).toHaveAttribute("dir", "rtl");
    await expect(html).toHaveAttribute("lang", "he");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "הטיולים שלי",
    );

    // The very first HTML the server sends is already RTL, so there is no flash.
    const response = await page.request.get("/");
    expect(await response.text()).toMatch(/<html[^>]*lang="he"[^>]*dir="rtl"/);

    await page.reload();
    await expect(html).toHaveAttribute("dir", "rtl");

    await page.getByRole("button", { name: "English" }).first().click();
    await expect(html).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "My trips",
    );
  });

  test("shows bottom tabs on phones and a side rail on larger screens", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/");
    const sidebar = page.getByTestId("nav-sidebar");
    const bottomTabs = page.getByTestId("nav-bottom");

    if (isMobile) {
      await expect(bottomTabs).toBeVisible();
      await expect(sidebar).toBeHidden();
    } else {
      await expect(sidebar).toBeVisible();
      await expect(bottomTabs).toBeHidden();
    }
  });

  test("navigates between sections and marks the current page", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/");
    const nav = page.getByTestId(isMobile ? "nav-bottom" : "nav-sidebar");

    await nav.getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Settings",
    );
    await expect(nav.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("the side rail sits on the start side: left in English, right in Hebrew", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "The side rail is a tablet/desktop layout");
    const viewportWidth = page.viewportSize()!.width;
    const sidebar = page.getByTestId("nav-sidebar").locator("xpath=..");

    await page.goto("/");
    expect((await sidebar.boundingBox())!.x).toBeLessThan(viewportWidth / 2);

    await page.getByRole("button", { name: "עברית" }).first().click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    expect((await sidebar.boundingBox())!.x).toBeGreaterThan(viewportWidth / 2);
  });

  test("directional icons mirror in RTL", async ({ page }) => {
    const icon = page.getByTestId("directional-icon");
    const scale = () => icon.evaluate((el) => getComputedStyle(el).scale);

    await page.goto("/");
    expect(await scale()).toBe("none");

    await page.getByRole("button", { name: "עברית" }).first().click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    expect(await scale()).toMatch(/^-1/);
  });

  test("the skip link moves keyboard focus to the main content", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "Keyboard navigation is checked on desktop");
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Skip to main content" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
  });
});

test.describe("accessibility", () => {
  const publicPaths = [
    "/sign-in",
    "/sign-up",
    "/forgot-password",
    "/reset-password",
  ];
  const appPaths = ["/", "/settings"];

  for (const locale of ["en", "he"] as const) {
    for (const path of publicPaths) {
      test(`${path} has no detectable WCAG A/AA violations (${locale})`, async ({
        page,
      }) => {
        await setLocaleCookie(page, locale);
        await page.goto(path);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(results.violations).toEqual([]);
      });
    }

    test(`app pages have no detectable WCAG A/AA violations (${locale})`, async ({
      page,
    }) => {
      const user = await createUser({ prefix: "a11y", locale });
      await signIn(page, user);
      for (const path of appPaths) {
        await page.goto(path);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(results.violations, path).toEqual([]);
      }
    });

    test(`onboarding has no detectable WCAG A/AA violations (${locale})`, async ({
      page,
    }) => {
      const user = await createUser({
        prefix: "a11y-onboarding",
        locale,
        onboarded: false,
      });
      await signIn(page, user);
      await expect(page).toHaveURL(/\/onboarding$/);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
});
