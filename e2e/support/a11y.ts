import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * Axe on a settled page. Opening and closing menus, sheets and dialogs animates
 * opacity, and a half-faded element measures as low contrast, so this waits until
 * no finite animation is running (spinners loop forever and are ignored). After an
 * in-app navigation Next.js streams the new <title> in separately, so it waits for
 * that too. A toast can time out while the scan runs; Sonner drops its transitions
 * under reduced motion, so the scan runs with reduced motion and a toast is then
 * either fully visible or gone, never half-faded.
 */
export async function expectNoViolations(page: Page, label: string) {
  await expect(page).toHaveTitle(/\S/);
  await page.emulateMedia({ reducedMotion: "reduce" });
  try {
    await page.waitForFunction(() =>
      document
        .getAnimations()
        .every(
          (animation) =>
            animation.playState !== "running" ||
            animation.effect?.getComputedTiming().iterations === Infinity,
        ),
    );
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations, label).toEqual([]);
  } finally {
    await page.emulateMedia({ reducedMotion: null });
  }
}
