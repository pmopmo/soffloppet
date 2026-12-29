import { expect, expectNoHorizontalScroll, RACE, test } from "./fixtures";

// Public pages: one landmark structure, one h1, the fiction notice, no sideways scrolling.
// Full-page screenshots end up in test-results/ for a quick visual look.
for (const [name, path, status] of [
  ["home", "/", 200],
  ["race", RACE, 200],
  ["form", `${RACE}/anmalan`, 200],
  ["privacy", "/integritet", 200],
  ["not-found", "/finns-inte", 404],
] as const) {
  test(`${name} page: structure, notice and layout`, async ({ page }, testInfo) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(status);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("header").first()).toBeVisible();
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("footer")).toContainText(/fiktivt/i);
    await expectNoHorizontalScroll(page);
    await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true });
  });
}

test("keyboard: the first Tab reaches a visible, focused link", async ({ page, browserName }) => {
  test.skip(!!test.info().project.use.isMobile, "no keyboard on a phone");
  await page.goto("/");
  // Firefox (like Safari) may skip links on Tab depending on platform settings.
  test.skip(browserName === "firefox", "Tab-to-link depends on OS settings in Firefox");
  await page.keyboard.press("Tab");
  const focused = page.locator(":focus");
  await expect(focused).toBeVisible();
  const outline = await focused.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
});
