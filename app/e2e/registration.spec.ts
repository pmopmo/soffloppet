import { expect, expectNoHorizontalScroll, RACE, register, test } from "./fixtures";

test("home → race page → registration → private confirmation page", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page.getByText(/fiktivt/i).first()).toBeVisible();
  await page.getByRole("link", { name: /anmäl/i }).first().click();
  await expect(page).toHaveURL(/\/lopp\/mellandagsvilan-2026(\/anmalan)?$/);

  const url = await register(page, { name: "Åsa Öberg", raceClass: "Soffelit" });
  expect(url).toMatch(/\/anmalan\/[A-Za-z0-9_-]{16}\?token=[A-Za-z0-9_-]{43}$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Välkommen till Mellandagsvilan 2026, Åsa Öberg!",
  );
  await expect(page.locator(".bib__number")).toHaveText(/^\d+$/);
  // The private link is shown for copying and equals the page URL.
  await expect(page.getByLabel("Privat länk")).toHaveValue(url);
  await expectNoHorizontalScroll(page);
});

test("the form shows server-side errors in Swedish and keeps the input", async ({ page }) => {
  await page.goto(`${RACE}/anmalan`);
  // An emoji passes the browser's checks but not the server's (the PDF font can't print it).
  await page.getByLabel("Deltagarens namn").fill("Soffan 🛋");
  await page.getByLabel("Soffmotionär").check();
  await page.getByLabel("Jag har rätt att anmäla deltagaren").check();
  await page.getByRole("button", { name: "Skicka anmälan" }).click();
  const summary = page.getByRole("alert");
  await expect(summary).toContainText("Anmälan kunde inte skickas");
  await expect(summary).toContainText("🛋");
  await expect(page.getByLabel("Deltagarens namn")).toHaveValue("Soffan 🛋");
  await expect(page.getByLabel("Deltagarens namn")).toHaveAttribute("aria-invalid", "true");
  await summary.getByRole("link").first().click();
  await expect(page.getByLabel("Deltagarens namn")).toBeFocused();
});

test("the browser blocks an empty form before it is sent", async ({ page }) => {
  await page.goto(`${RACE}/anmalan`);
  await page.getByRole("button", { name: "Skicka anmälan" }).click();
  await expect(page).toHaveURL(/\/anmalan$/);
  const valid = await page
    .getByLabel("Deltagarens namn")
    .evaluate((el) => (el as HTMLInputElement).validity.valid);
  expect(valid).toBe(false);
});

test("PDFs behind the private link: start certificate, bib and gift certificate", async ({
  page,
}) => {
  await register(page, { greeting: "God jul! Från Erik" });
  for (const name of ["Startbevis", "Nummerlapp", "Gåvobevis"]) {
    const href = await page
      .getByRole("link", { name: new RegExp(`^${name}`) })
      .getAttribute("href");
    expect(href, name).toBeTruthy();
    const res = await page.request.get(href ?? "");
    expect(res.status(), name).toBe(200);
    expect(res.headers()["content-type"]).toBe("application/pdf");
    expect(res.headers()["cache-control"]).toContain("no-store");
    expect((await res.body()).subarray(0, 5).toString()).toBe("%PDF-");
  }
});

test("report a finish, then download the diploma", async ({ page }) => {
  await register(page);
  const finish = page.locator("#malgang");
  await expect(finish).toContainText("Pågående");
  await expect(page.getByRole("link", { name: /^Diplom/ })).toHaveCount(0);

  // Invalid time: error on the same page, nothing saved.
  await finish.getByLabel("Timmar").fill("x");
  await finish.getByRole("button", { name: "Rapportera målgång" }).click();
  await expect(page.locator("#malgang").getByRole("alert")).toContainText("siffror");

  await page.locator("#malgang").getByLabel("Timmar").fill("3");
  await page.locator("#malgang").getByLabel("Minuter").fill("15");
  await page.locator("#malgang").getByRole("button", { name: "Rapportera målgång" }).click();
  await expect(page).toHaveURL(/#malgang$/);
  await expect(page.locator("#malgang")).toContainText("I mål");
  await expect(page.locator("#malgang")).toContainText("3 tim 15 min");

  const href = await page.getByRole("link", { name: /^Diplom/ }).getAttribute("href");
  const res = await page.request.get(href ?? "");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
});

test("delete a registration through the private link", async ({ page }) => {
  const url = await register(page, { name: "Raderas Snart" });
  const danger = page.locator("#radera");
  await danger.getByLabel(/Ja, radera anmälan för Raderas Snart/).check();
  await danger.getByRole("button", { name: "Radera anmälan" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anmälan är raderad");
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anmälan hittades inte");
});

test("a changed token gives the same 'not found' page", async ({ page }) => {
  const url = await register(page);
  const last = url.at(-1) === "A" ? "B" : "A";
  const response = await page.goto(`${url.slice(0, -1)}${last}`);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anmälan hittades inte");
  await expect(page.getByText("Åsa Öberg")).toHaveCount(0);
});
