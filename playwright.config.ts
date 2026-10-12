import { existsSync } from "node:fs";

import { defineConfig, devices } from "@playwright/test";

// Test-only settings (secret key for creating users, Mailpit URL): `npm run env:local`.
if (existsSync(".env.e2e.local")) process.loadEnvFile(".env.e2e.local");

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  // Every spec runs on a phone-sized and a desktop viewport.
  projects: [
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } },
      // Email round-trip flows are covered once, on desktop.
      grepInvert: /@desktop-only/,
    },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  // Tests run against a production build, as users would experience it.
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    // Links in Auth emails must point at the test server.
    env: { SITE_URL: baseURL },
    timeout: 180_000,
  },
});
