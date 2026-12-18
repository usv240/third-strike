import { expect, test } from "@playwright/test";

test("search finds a group from a misspelled name and opens its card", async ({ page }) => {
  await page.goto("/check");
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox").fill("warner robbins american");
  const hit = page.getByRole("listbox").getByRole("option").filter({ hasText: "Warner Robins American" }).first();
  await expect(hit).toBeVisible();
  await hit.click();
  await expect(page).toHaveURL(/\/org\/581971535$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Warner Robins American");
  await expect(page.getByText("File by").first()).toBeVisible();
});

test("Enter on a name with no clear match keeps the list open instead of opening another group", async ({ page }) => {
  await page.goto("/check");
  await page.waitForLoadState("networkidle");
  const box = page.getByRole("combobox");
  await box.fill("Seattle Youth Soccer Association");
  await box.press("Enter");
  await expect(page.getByText(/come close\. Pick yours/)).toBeVisible();
  await expect(page).toHaveURL(/\/check$/);
});

test("Enter on a clear name opens that group", async ({ page }) => {
  await page.goto("/check");
  await page.waitForLoadState("networkidle");
  const box = page.getByRole("combobox");
  await box.fill("warner robins american");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/org\/581971535$/);
});

test("the sample card shows the date, the timeline and a calendar file", async ({ page }) => {
  await page.goto("/org/sample");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Maple Ridge Band Boosters");
  await expect(page.getByText("May 17, 2027").first()).toBeVisible();
  const ics = await page.request.get("/feeds/org/sample.ics");
  expect(ics.status()).toBe(200);
  expect(await ics.text()).toContain("BEGIN:VCALENDAR");
});

test("an info button opens a plain-words note with the keyboard", async ({ page }) => {
  await page.goto("/org/sample");
  await page.waitForLoadState("networkidle");
  const info = page.getByRole("button", { name: /^About:/ }).first();
  await info.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("the theme switch changes to dark and back", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const toggle = page.getByRole("button", { name: /Change theme/ }).first();
  test.skip(!(await toggle.isVisible()), "Theme switch sits in the phone menu");
  const before = await page.locator("html").getAttribute("data-theme");
  await toggle.click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", before ?? "");
});

test("a whole list runs from a preset and offers letters", async ({ page }) => {
  await page.goto("/bring-your-list");
  await page.waitForLoadState("networkidle");
  const row = page.locator(".presets li").filter({ hasText: "messy" });
  await row.getByRole("button", { name: "Run it" }).click();
  await expect(page.getByText(/of 30 groups found/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: /Print \d+ reminder letter/ })).toBeEnabled();
});

test("the developer console calls the live API", async ({ page }) => {
  await page.goto("/developers");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.locator(".console-meta .ok")).toHaveText("200", { timeout: 15_000 });
  await expect(page.locator(".console-res pre")).toContainText("Maple Ridge Band Boosters");
});

test("every main page loads with one h1 and no page-level sideways scroll", async ({ page }) => {
  for (const path of ["/", "/learn", "/proof", "/stack", "/developers", "/bring-your-list", "/about", "/status", "/change-the-answer"]) {
    await page.goto(path);
    await expect(page.locator("h1"), path).toHaveCount(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});

test("the phone menu opens, changes the theme, and closes on a new page", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The menu is for phones");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Menu" }).click();
  const sheet = page.locator("#mob-sheet");
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: /Change theme/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await sheet.getByRole("link", { name: "Learn" }).click();
  await expect(page).toHaveURL(/\/learn$/);
  await expect(sheet).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the landing tour explains the sample card and links onward", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Take the 60-second tour" }).click();
  await expect(page).toHaveURL(/\/org\/sample\?tour=1$/);
  const tour = page.getByRole("region", { name: "The 60-second tour" });
  await expect(tour).toBeVisible();
  await expect(tour.getByText("File by", { exact: true })).toBeVisible();
  await tour.getByRole("link", { name: /second opinion/ }).click();
  await expect(page).toHaveURL(/#second-opinion$/);
});

test("a try to change the answer is held and shows what came back", async ({ page }) => {
  await page.goto("/change-the-answer");
  await expect(page.getByRole("heading", { level: 1, name: "Try to change the answer" })).toBeVisible();
  await page.getByRole("button", { name: "Try it: Write the opposite answer into the database" }).click();
  await expect(page.getByText("Held by: The database rule.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/ERROR 23514: verdict guard/)).toBeVisible();
  await expect(page.getByText(/The answer on file after this try: File now/)).toBeVisible();
  await page.getByRole("button", { name: "Try it: Use the key a browser could hold" }).click();
  await expect(page.getByText("Held by: Grants and row level security.")).toBeVisible({ timeout: 20_000 });
});
