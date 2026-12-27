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

test("a picked state carries into the search, and the figures stay in view on a phone", async ({ page }) => {
  await page.goto("/map");
  await page.waitForLoadState("networkidle");
  await page.locator(".tile", { hasText: "OR" }).click();
  await expect(page.locator(".tilemap-panel h2")).toBeInViewport();
  const box = page.getByRole("combobox", { name: "Find a group in Oregon" });
  await box.fill("PTA");
  await expect(page.getByRole("option").first()).toContainText(", OR,", { timeout: 15000 });
});

test("the state map has a Spanish page", async ({ page }) => {
  await page.goto("/es/map");
  await expect(page.locator("h1")).toHaveText("A un formulario de perder su exención");
  await page.waitForLoadState("networkidle");
  await page.locator(".tile", { hasText: "NY" }).click();
  await expect(page.locator(".tilemap-panel h2")).toHaveText("Nueva York");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
