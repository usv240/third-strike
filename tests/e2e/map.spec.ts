import { expect, test } from "@playwright/test";

test("the state map changes with a press or an arrow key, and agrees with its table", async ({ page }) => {
  await page.goto("/map");
  await page.waitForLoadState("networkidle");
  const panel = page.locator(".tilemap-panel");
  await expect(panel.getByRole("heading", { name: "Georgia" })).toBeVisible();

  await page.locator(".tile", { hasText: "TX" }).click();
  await expect(panel.getByRole("heading", { name: "Texas" })).toBeVisible();
  const shown = (await panel.locator("strong").first().innerText()).replace(/ groups?$/, "");
  const row = page.locator(".tilemap-table tbody tr", { has: page.getByRole("rowheader", { name: "Texas", exact: true }) });
  await expect(row.locator("td").first()).toHaveText(shown);

  await page.keyboard.press("ArrowRight");
  await expect(panel.getByRole("heading", { name: "Texas" })).toHaveCount(0);
});

test("the state map fits the screen and has a square for every state", async ({ page }) => {
  await page.goto("/map");
  await expect(page.locator(".tile")).toHaveCount(52);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const box = await page.locator(".tile").first().boundingBox();
  expect(box!.width, "large enough to press").toBeGreaterThanOrEqual(24);
});
