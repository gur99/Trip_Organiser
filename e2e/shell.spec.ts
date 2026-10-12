import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const LOCALE_COOKIE = "NEXT_LOCALE";

async function useLocale(page: Page, locale: "en" | "he") {
  await page.context().addCookies([
    {
      name: LOCALE_COOKIE,
      value: locale,
      url: test.info().project.use.baseURL!,
    },
  ]);
}

test.describe("default language", () => {
  // The browser says Hebrew, but the product starts in English until the user chooses.
  test.use({ locale: "he-IL" });

  test("starts in English/LTR even when the browser prefers Hebrew", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "My trips",
    );
  });
});

test.describe("language switching", () => {
  test("switching to Hebrew flips the direction, persists, and is server-rendered", async ({
    page,
  }) => {
    await page.goto("/");
    const html = page.locator("html");

    await page.getByRole("button", { name: "עברית" }).click();
    await expect(html).toHaveAttribute("dir", "rtl");
    await expect(html).toHaveAttribute("lang", "he");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "הטיולים שלי",
    );
    await expect(page.getByRole("button", { name: "עברית" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // The very first HTML the server sends is already RTL, so there is no flash.
    const response = await page.request.get("/");
    expect(await response.text()).toMatch(/<html[^>]*lang="he"[^>]*dir="rtl"/);

    await page.reload();
    await expect(html).toHaveAttribute("dir", "rtl");

    await page.getByRole("button", { name: "English" }).click();
    await expect(html).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "My trips",
    );
  });

  test("the settings page changes the language", async ({ page }) => {
    await page.goto("/settings");
    await page.getByRole("main").getByRole("button", { name: "עברית" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("הגדרות");
  });
});

test.describe("responsive shell", () => {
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
    const ltrBox = (await sidebar.boundingBox())!;
    expect(ltrBox.x).toBeLessThan(viewportWidth / 2);

    await useLocale(page, "he");
    await page.reload();
    const rtlBox = (await sidebar.boundingBox())!;
    expect(rtlBox.x).toBeGreaterThan(viewportWidth / 2);
  });

  test("directional icons mirror in RTL", async ({ page }) => {
    const icon = page.getByTestId("directional-icon");
    const scale = () => icon.evaluate((el) => getComputedStyle(el).scale);

    await page.goto("/");
    expect(await scale()).toBe("none");

    await useLocale(page, "he");
    await page.reload();
    expect(await scale()).toMatch(/^-1/);
  });

  test("the skip link moves keyboard focus to the main content", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "Keyboard navigation is checked on desktop");
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Skip to main content" });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
  });
});

test.describe("accessibility", () => {
  for (const locale of ["en", "he"] as const) {
    for (const path of ["/", "/settings"]) {
      test(`${path} has no detectable WCAG A/AA violations (${locale})`, async ({
        page,
      }) => {
        await useLocale(page, locale);
        await page.goto(path);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(results.violations).toEqual([]);
      });
    }
  }
});
