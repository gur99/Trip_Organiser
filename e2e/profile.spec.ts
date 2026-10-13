import { expect, test } from "@playwright/test";

import { formAlert, signIn } from "./support/auth";
import { solidPng } from "./support/png";
import { createUser, getProfile } from "./support/users";

const PNG = solidPng(64, 48);

test.describe("profile settings", () => {
  test("changes the display name and shows it in the header", async ({
    page,
  }) => {
    const user = await createUser({
      prefix: "rename",
      displayName: "Old Name",
    });
    await signIn(page, user);
    await page.goto("/settings");

    const name = page.getByLabel("Display name");
    await name.fill("   ");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Enter a name.")).toBeVisible();

    await name.fill("יעל Traveler");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toHaveText("Saved");
    await expect(
      page.getByRole("link", { name: "Account settings for יעל Traveler" }),
    ).toBeVisible();
    expect((await getProfile(user.id)).display_name).toBe("יעל Traveler");
  });

  test("shows the account email read-only and left-to-right", async ({
    page,
  }) => {
    const user = await createUser({ prefix: "email-view", locale: "he" });
    await signIn(page, user);
    await page.goto("/settings");
    const email = page.locator("#settings-email");
    await expect(email).toHaveText(user.email);
    await expect(email).toHaveAttribute("dir", "ltr");
  });

  test("uploads, replaces and removes a private profile photo", async ({
    page,
  }) => {
    const user = await createUser({
      prefix: "avatar",
      displayName: "Photo Person",
    });
    await signIn(page, user);
    await page.goto("/settings");

    await page.getByTestId("avatar-input").setInputFiles({
      name: "me.png",
      mimeType: "image/png",
      buffer: PNG,
    });
    const photo = page.getByRole("img", {
      name: "Profile photo of Photo Person",
    });
    await expect(photo).toBeVisible();
    // Served through a short-lived signed URL from a private bucket.
    await expect(photo).toHaveAttribute(
      "src",
      /\/storage\/v1\/object\/sign\/avatars\/.+token=/,
    );

    const firstPath = (await getProfile(user.id)).avatar_path;
    expect(firstPath).toMatch(new RegExp(`^${user.id}/[0-9a-f-]{36}\\.webp$`));

    await page.getByTestId("avatar-input").setInputFiles({
      name: "me2.png",
      mimeType: "image/png",
      buffer: PNG,
    });
    await expect
      .poll(async () => (await getProfile(user.id)).avatar_path)
      .not.toBe(firstPath);

    await page.reload();
    await expect(
      page.getByRole("img", { name: "Profile photo of Photo Person" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Remove photo" }).click();
    await expect(
      page.getByRole("img", { name: "Profile photo of Photo Person" }),
    ).toHaveCount(0);
    expect((await getProfile(user.id)).avatar_path).toBeNull();
  });

  test("rejects unsupported file types before uploading", async ({ page }) => {
    const user = await createUser({ prefix: "avatar-type" });
    await signIn(page, user);
    await page.goto("/settings");
    await page.getByTestId("avatar-input").setInputFiles({
      name: "evil.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"),
    });
    await expect(formAlert(page)).toHaveText(
      "Choose a JPG, PNG or WebP image.",
    );
  });
});
