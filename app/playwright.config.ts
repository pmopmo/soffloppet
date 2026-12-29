// Browser tests (Playwright) against a local wrangler dev server with its own throwaway D1.
// Run: npm run e2e   (first time: npx playwright install chromium firefox)
// Only chromium and firefox: webkit lacks system libraries on the owner's machine.
import { defineConfig, devices } from "@playwright/test";

const PORT = 8788;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const MOBILE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    locale: "sv-SE",
    timezoneId: "Europe/Stockholm",
    screenshot: "on",
    trace: "on",
  },
  projects: [
    { name: "chromium-desktop", use: { ...devices["Desktop Chrome"] } },
    // Firefox has no isMobile support; a 390×844 viewport still tests the mobile layout.
    { name: "firefox-desktop", use: { ...devices["Desktop Firefox"] } },
    { name: "chromium-mobile", use: { ...devices["Desktop Chrome"], ...MOBILE } },
    {
      name: "firefox-mobile",
      use: { ...devices["Desktop Firefox"], viewport: MOBILE.viewport },
    },
  ],
  webServer: {
    command: "bash scripts/e2e-server.sh",
    url: `${BASE_URL}/healthz`,
    // Always a fresh server and database, never a stray process on the port.
    reuseExistingServer: false,
    timeout: 120_000,
    env: { E2E_PORT: String(PORT), WRANGLER_SEND_METRICS: "false" },
  },
});
