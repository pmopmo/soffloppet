import { test as base, expect, type Page } from "@playwright/test";

/**
 * Every test looks like a different visitor: wrangler dev passes CF-Connecting-IP through to
 * the Worker's rate limiter, so parallel tests from 127.0.0.1 don't share one limit.
 */
export const test = base.extend({
  extraHTTPHeaders: async ({ extraHTTPHeaders }, use) => {
    const ip = `2001:db8:${Array.from(crypto.getRandomValues(new Uint16Array(6)), (n) => n.toString(16)).join(":")}`;
    await use({ ...extraHTTPHeaders, "CF-Connecting-IP": ip });
  },
});
export { expect };

export const RACE = "/lopp/mellandagsvilan-2026";

/** Fills in and submits the registration form like a visitor; returns the private page URL. */
export async function register(
  page: Page,
  { name = "Åsa Öberg", raceClass = "Ultravila", greeting = "" } = {},
): Promise<string> {
  await page.goto(`${RACE}/anmalan`);
  await page.getByLabel("Deltagarens namn").fill(name);
  await page.getByLabel(raceClass).check();
  if (greeting) await page.getByLabel("Hälsning på gåvoutskriften").fill(greeting);
  await page.getByLabel("Jag har rätt att anmäla deltagaren").check();
  await page.getByRole("button", { name: "Skicka anmälan" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Välkommen till");
  return page.url();
}

/** No sideways scrolling: the page fits the viewport (mobile layout check). */
export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "horizontal overflow in px").toBeLessThanOrEqual(0);
}
