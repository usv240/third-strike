import { expect, test } from "@playwright/test";

// The home page's three days of one real club, the model table on /proof, "Try to fool the note" and the list of what
// the card does not decide. Run against a deployed copy: BASE_URL=https://<preview> npx playwright test four-borrowed

test("the home page steps through one club's three days by click and by keyboard", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const tabs = page.getByRole("tablist", { name: "Three days in the club's IRS record" });
  await expect(tabs.getByRole("tab")).toHaveCount(3);
  const panel = page.locator(".replay-panel[data-on]");
  await expect(panel).toContainText("2 years missing");
  await expect(panel).toContainText("December 15, 2025");
  await expect(panel).toContainText("File now");

  await tabs.getByRole("tab", { name: /Dec 15, 2025/ }).click();
  await expect(tabs.getByRole("tab", { name: /Dec 15, 2025/ })).toHaveAttribute("aria-selected", "true");
  await expect(panel).toContainText("Status cancelled on December 15, 2025.");

  await page.keyboard.press("ArrowRight");
  const last = tabs.getByRole("tab", { name: /Dec 8, 2026/ });
  await expect(last).toBeFocused();
  await expect(last).toHaveAttribute("aria-selected", "true");
  await expect(panel).toContainText("358 days");
  await expect(panel).toContainText("March 8, 2028");
  await expect(page.locator(".replay [aria-live]")).toContainText("Dec 8, 2026");

  await page.keyboard.press("Home");
  await expect(tabs.getByRole("tab").first()).toBeFocused();
  await expect(page.getByRole("link", { name: "Follow the whole replay" })).toHaveAttribute("href", "/proof/replay");
});

test("with scripts off the home page shows all three days", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator(".replay-tabs")).toBeHidden();
  const panels = page.locator(".replay-panel");
  await expect(panels).toHaveCount(3);
  for (const text of ["File now", "Status cancelled on December 15, 2025.", "March 8, 2028"]) {
    await expect(page.locator(".replay").getByText(text, { exact: false }).first()).toBeVisible();
  }
  await context.close();
});

test("the Spanish home page has the same three days, in Spanish", async ({ page }) => {
  await page.goto("/es");
  await page.waitForLoadState("networkidle");
  const tabs = page.getByRole("tablist", { name: /Tres días/ });
  await expect(tabs.getByRole("tab")).toHaveCount(3);
  await expect(page.locator(".replay-panel[data-on]")).toContainText("Faltan 2 años");
  await expect(page.locator(".replay-panel[data-on]")).toContainText("Presentar ya");
});

test("the proof page says where a model is used and where it is not", async ({ page }) => {
  await page.goto("/proof#models");
  const table = page.locator(".model-table");
  await expect(table.locator("tbody tr")).toHaveCount(10);
  await expect(table).toContainText("The handover note");
  await expect(table.locator("tbody tr").filter({ hasText: "The handover note" })).toContainText("Amazon Bedrock");
  await expect(table.locator("tbody tr").filter({ hasText: "Years missing and the last day to file" })).toContainText("No model");
});

test("a mistake planted in the sample note is crossed out with the fact it broke", async ({ page }) => {
  await page.goto("/change-the-answer#fool-the-note");
  await page.waitForLoadState("networkidle");
  const result = page.locator(".fool-result");
  await expect(result).toContainText("6 of 6 sentences pass the checks");

  await page.getByRole("button", { name: "Move the last day a week later" }).click();
  await expect(page.getByRole("button", { name: "Move the last day a week later" })).toHaveAttribute("aria-pressed", "true");
  await expect(result).toContainText("Crossed out");
  await expect(result).toContainText("Uses a number the cited record does not hold (24)");
  await expect(result.locator(".fact-quote")).toContainText("May 17, 2027");

  await page.getByRole("button", { name: "Promise the group is safe" }).click();
  await expect(result).toContainText("Asks for the older missing years");

  await page.getByRole("button", { name: "Write your own sentence" }).click();
  await page.getByLabel("Your sentence, added to the note").fill("The group is safe.");
  await expect(result).toContainText("This sentence passes");
  await expect(page.getByRole("link", { name: /^See the note on the sample group.s page$/ })).toHaveAttribute("href", "/org/sample#ho-h");
});

test("the sample group's page links to the note check", async ({ page }) => {
  await page.goto("/org/sample");
  await expect(page.getByRole("link", { name: "Try to fool the note" })).toHaveAttribute("href", "/change-the-answer#fool-the-note");
});

test("the method page lists what the card does not decide, each with a step instead", async ({ page }) => {
  await page.goto("/proof/method#not-decided");
  const list = page.locator(".not-decided > li");
  expect(await list.count()).toBeGreaterThanOrEqual(6);
  for (const item of await list.all()) await expect(item).toContainText("Instead:");
  await expect(page.locator("#not-decided")).toContainText("Whether a form went in after the IRS file date");
});

test("the stack page times one real deploy", async ({ page }) => {
  await page.goto("/stack#toolkit");
  await expect(page.locator("#toolkit")).toContainText("A deploy, timed.");
  await expect(page.locator("#toolkit")).toContainText("built in 25 s");
});

test("the new blocks keep the page free of sideways scroll on a phone, in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const theme of ["light", "dark"]) {
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    for (const path of ["/", "/es", "/proof", "/proof/method", "/change-the-answer"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} ${theme}`).toBeLessThanOrEqual(1);
    }
  }
});
