import { expect, test, type Page } from "@playwright/test";

// Review by an AI agent set up as a strict contest judge, December 24: "Check a whole list" and "For districts and councils".
// Run against a live server, like site.spec.ts: npx playwright test tests/e2e/list-district.spec.ts

async function useList(page: Page, text: string) {
  await page.goto("/bring-your-list");
  await page.waitForLoadState("networkidle");
  await page.locator("#paste").fill(text);
  await page.getByRole("button", { name: "Use this list" }).click();
  return page.locator('section[aria-labelledby="map-h"]');
}

// ---- The first pasted row

test("a pasted list with no heading row keeps its first line and reads the city", async ({ page }) => {
  const step = await useList(page, "Lassiter High School Band Boosters, Marietta\nOak Grove PTA, Atlanta\nDecatur Hs PTSA, Decatur");
  await expect(step).toContainText("Pasted list: 3 rows.");
  await expect(step.locator("table.preview thead th")).toHaveText(["Group", "City"]);
  const lines = step.locator("table.preview tbody tr");
  await expect(lines).toHaveCount(3);
  await expect(lines.first().locator("td")).toHaveText(["Lassiter High School Band Boosters", "Marietta"]);
  await expect(step.getByLabel("City", { exact: true }), "the city column is in use").toHaveValue("1");
  await expect(step).not.toContainText("First row used as headings");
  await step.getByRole("button", { name: /^Check the list \(3 rows\)/ }).click();
  await expect(page.getByText(/of 3 groups found/)).toBeVisible({ timeout: 30_000 });
  expect(await page.locator(".list-error").allInnerTexts(), "the list shows no error").toEqual([]);
});

test("a heading row is named, and one click reads it as a group instead", async ({ page }) => {
  const step = await useList(page, "Name, City\nOak Grove PTA, Atlanta");
  await expect(step).toContainText("Pasted list: 1 row.");
  await expect(step).toContainText("First row used as headings.");
  await expect(step.locator("table.preview thead th")).toHaveText(["Name", "City"]);
  await step.getByRole("button", { name: "Treat the first row as a group" }).click();
  await expect(step).toContainText("Pasted list: 2 rows.");
  await expect(step).toContainText("Every row read as a group.");
  await expect(step.locator("table.preview tbody tr").first().locator("td")).toHaveText(["Name", "City"]);
  await step.getByRole("button", { name: "Use the first row as headings" }).click();
  await expect(step).toContainText("Pasted list: 1 row.");
  await expect(step).toContainText("First row used as headings.");
});

test("the paste box's own example reads the way it looks: a name and city, a name, an EIN", async ({ page }) => {
  await page.goto("/bring-your-list");
  await page.waitForLoadState("networkidle");
  const example = await page.locator("#paste").getAttribute("placeholder");
  expect(example?.split("\n")).toHaveLength(3);
  const step = await useList(page, example ?? "");
  await expect(step).toContainText("Pasted list: 3 rows.");
  await expect(step.locator("table.preview thead th")).toHaveText(["Group", "City", "EIN"]);
  await expect(step.locator("table.preview tbody tr").first().locator("td")).toHaveText(["Lakeside High Band Boosters", "Lakeside", ""]);
  await expect(step.locator("table.preview tbody tr").nth(2).locator("td")).toHaveText(["", "", "00-1234567"]);
  await step.getByRole("button", { name: /^Check the list/ }).click();
  // The example's EIN is the sample group's.
  await expect(page.locator("table.results a", { hasText: "Maple Ridge Band Boosters" })).toBeVisible({ timeout: 30_000 });
});

// ---- Choosing among groups that share a name (judge audit 18)

test("a picked group can be changed, and None of these leaves the row without one", async ({ page }) => {
  const step = await useList(page, "Lincoln Elementary PTA");
  await step.getByRole("button", { name: /^Check the list \(1 row\)/ }).click();
  const row = page.locator("table.results tbody tr").first();
  const choices = row.getByRole("group", { name: "Pick the right group for Lincoln Elementary PTA" });
  await expect(choices).toBeVisible({ timeout: 30_000 });
  const first = choices.locator(".pick-one").first();
  const name = await first.locator("strong").innerText();
  await first.click();
  await expect(row.getByRole("link", { name })).toBeVisible();
  const change = row.getByRole("button", { name: "Change the group picked for Lincoln Elementary PTA" });
  await expect(change, "focus lands on the way back").toBeFocused();
  await change.click();
  await expect(choices).toBeVisible();
  await choices.getByRole("button", { name: "None of these" }).click();
  await expect(row).toContainText("None of the groups offered. Try the EIN, or the school's name on its own.");
  await expect(page.getByText(/^0 of 1 /)).toBeVisible();
  await row.getByRole("button", { name: "Change the answer for Lincoln Elementary PTA" }).click();
  await expect(choices).toBeVisible();
});

// ---- A row the firewall sets aside
// The managed firewall stands in front of the deployed site only. These tests stand in for it on any server: a request
// to the matcher that `refuses` picks out gets the firewall's own kind of answer, a 403 that is not JSON.

async function firewall(page: Page, refuses: (body: string) => boolean) {
  const seen: string[] = [];
  await page.route("**/api/app/match", async (route) => {
    const body = route.request().postData() ?? "";
    seen.push(body);
    if (refuses(body)) await route.fulfill({ status: 403, contentType: "text/html", body: "<html><body><h1>403 Forbidden</h1></body></html>" });
    else await route.continue();
  });
  return seen;
}

test("a row the firewall sets aside is marked, and every other row is checked", async ({ page }) => {
  const seen = await firewall(page, (body) => body.includes("<script>"));
  const step = await useList(page, "Lassiter Band Boosters, Marietta\n<script>alert(1)</script>\nMaple Ridge Band Boosters\n00-1234567");
  await step.getByRole("button", { name: /^Check the list \(4 rows\)/ }).click();
  await expect(page.getByText(/of 4 groups found, 1 set aside by the site's firewall/)).toBeVisible({ timeout: 30_000 });
  const rows = page.locator("table.results tbody tr");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(1)).toContainText("Not checked. The site's firewall set this row aside; take out symbols such as < and > and check it again.");
  await expect(page.getByText("The site's firewall set this row aside")).toHaveCount(1);
  await expect(page.getByText("Not checked yet")).toHaveCount(0);
  await expect(rows.nth(3).locator("a", { hasText: "Maple Ridge Band Boosters" })).toBeVisible();
  expect(await page.locator(".list-error").allInnerTexts(), "no connection message, and no retry that sends the same rows").toEqual([]);
  // Four rows with one set aside take seven requests: the batch, a plain request, two halves, two single rows, a plain request.
  expect(seen.length).toBeLessThanOrEqual(8);
  expect(seen.filter((body) => body.includes("<script>")).length, "the row with markup is sent three times at most").toBeLessThanOrEqual(3);
  // The filter shows the row on its own, so it is easy to find in a long list.
  await page.getByRole("button", { name: /^Not checked\s*1$/ }).click();
  await expect(rows).toHaveCount(1);
});

test("a firewall holding every request marks no row, and the rest check once it lets go", async ({ page }) => {
  const seen = await firewall(page, () => true);
  const step = await useList(page, "Oak Grove Elementary PTA\n00-1234567\nMaple Ridge Band Boosters");
  await step.getByRole("button", { name: /^Check the list \(3 rows\)/ }).click();
  const note = page.locator(".list-error");
  await expect(note).toContainText("The site's firewall is holding requests from this connection for the moment.", { timeout: 30_000 });
  await expect(page.getByText("set this row aside")).toHaveCount(0);
  await expect(page.getByText(/0 of 3 groups found, 3 not checked yet/)).toBeVisible();
  expect(seen.length, "the batch and one plain request, then it stops").toBe(2);
  await page.unroute("**/api/app/match");
  await note.getByRole("button", { name: "Check the 3 rows left" }).click();
  await expect(page.getByText(/of 3 groups found(?!,)/)).toBeVisible({ timeout: 30_000 });
  await expect(note).toHaveCount(0);
});

test("a dropped connection keeps its own message and its retry", async ({ page }) => {
  await page.route("**/api/app/match", (route) => route.abort());
  const step = await useList(page, "Oak Grove Elementary PTA\n00-1234567");
  await step.getByRole("button", { name: /^Check the list \(2 rows\)/ }).click();
  const note = page.locator(".list-error");
  await expect(note).toContainText("The connection dropped. The rows checked so far are below; press Check the list to try again.");
  await page.unroute("**/api/app/match");
  await note.getByRole("button", { name: "Check the 2 rows left" }).click();
  await expect(page.locator("table.results a", { hasText: "Maple Ridge Band Boosters" })).toBeVisible({ timeout: 30_000 });
  await expect(note).toHaveCount(0);
});

// ---- For school districts: the cap

// Forty ZIP codes north of Atlanta, in Cobb, Cherokee, north Fulton, Forsyth, Gwinnett and DeKalb counties.
const METRO_40 = [
  "30004", "30005", "30009", "30022", "30024", "30040", "30041", "30043", "30044", "30045",
  "30046", "30047", "30052", "30060", "30062", "30064", "30066", "30067", "30068", "30075",
  "30076", "30078", "30080", "30082", "30084", "30087", "30092", "30093", "30096", "30097",
  "30101", "30102", "30114", "30115", "30127", "30144", "30152", "30188", "30189", "30338",
];
type District = { zips: string[]; empty: string[]; total: number; truncated: boolean; left_out: number; last_zip?: string; groups: { zip: string; ein: string }[] };

test("forty metro ZIP codes come back whole, and no ZIP code with groups is called empty", async ({ page }) => {
  const r = await page.request.get(`/api/app/district?zips=${METRO_40.join(",")}`);
  expect(r.status()).toBe(200);
  const d = (await r.json()) as District;
  expect(d.zips).toHaveLength(40);
  expect(d.total, "more than the old cap of 500").toBeGreaterThan(500);
  expect(d.groups.length).toBe(Math.min(d.total, 3000));
  expect(d.truncated).toBe(d.total > 3000);
  expect(d.left_out).toBe(d.total - d.groups.length);
  expect(new Set(d.groups.map((g) => g.ein)).size, "no group twice").toBe(d.groups.length);
  // The audit's ZIP code: 17 groups on its own, and reported as having none.
  const alone = (await (await page.request.get("/api/app/district?zips=30068")).json()) as District;
  expect(alone.total).toBeGreaterThan(0);
  expect(d.empty).not.toContain("30068");
  if (!d.truncated) expect(d.groups.filter((g) => g.zip === "30068")).toHaveLength(alone.total);
  // A ZIP code is called empty only when it is: none of its groups are in the list, and asked on its own it has none.
  const withGroups = new Set(d.groups.map((g) => g.zip));
  for (const z of d.empty) {
    expect(withGroups.has(z), z).toBe(false);
    expect(((await (await page.request.get(`/api/app/district?zips=${z}`)).json()) as District).total, z).toBe(0);
  }
});

test("the district page counts every group, draws the first 300 and offers the rest", async ({ page }) => {
  test.setTimeout(240_000);
  const d = (await (await page.request.get(`/api/app/district?zips=${METRO_40.join(",")}`)).json()) as District;
  const n = d.groups.length.toLocaleString("en-US");
  await page.goto("/for-districts");
  await page.waitForLoadState("networkidle");
  await page.locator("#district-zips").fill(METRO_40.join(", "));
  await page.getByRole("button", { name: "Gather the groups" }).click();
  await expect(page.locator(".district-count")).toHaveText(`${d.total.toLocaleString("en-US")} school groups in 40 ZIP codes`, { timeout: 30_000 });
  const found = page.locator(".district-found");
  await expect(found).not.toContainText(/No school group is on file for[^.]*30068/);
  if (d.truncated) await expect(found).toContainText(/Showing the first 3,000 of [\d,]+ groups, in ZIP code order; the list reaches ZIP code \d{5}\. Two shorter ZIP lists bring in the rest\./);
  else await expect(found).not.toContainText("Showing the first");
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible({ timeout: 20_000 });
  const rows = page.locator("table.results tbody tr");
  await expect(rows).toHaveCount(300);
  await expect(page.getByText(`Showing the first 300 of ${n} groups, most urgent first.`)).toBeVisible();
  // The counts take in every group, not only the 300 drawn.
  await expect(page.getByText(new RegExp(`of ${n} groups found(?!,)`))).toBeVisible({ timeout: 200_000 });
  await expect(page.getByText(new RegExp(`of ${n} ticked for the letters and the CSV`))).toBeVisible();
  expect(await page.locator(".list-error").allInnerTexts(), "the list shows no error").toEqual([]);
  await page.getByRole("button", { name: `Show all ${n} groups` }).click();
  await expect(rows).toHaveCount(d.groups.length);
});

test("inside one status the nearest day to file comes first", async ({ page }) => {
  await page.goto("/for-districts");
  await page.waitForLoadState("networkidle");
  await page.locator("#district-zips").fill("30062, 30068, 30075");
  await page.getByRole("button", { name: "Gather the groups" }).click();
  await expect(page.getByText(/of [\d,]+ groups found(?!,)/)).toBeVisible({ timeout: 60_000 });
  const rows = await page.locator("table.results tbody tr").evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll("td")].slice(-2).map((td) => (td as HTMLElement).innerText.trim())));
  const behind = rows.filter(([status]) => /missing/i.test(status));
  expect(behind.length).toBeGreaterThan(5);
  for (const label of new Set(behind.map(([s]) => s))) {
    const days = behind.filter(([s]) => s === label).map(([, d]) => (d ? Date.parse(d) : 0));
    expect(days, label).toEqual([...days].sort((a, b) => a - b));
  }
});

test("a set past the safety cap says how many groups are shown and where the list stops", async ({ page }) => {
  // No real set of forty ZIP codes is known to pass 3,000 groups, so the reply is stood in for here.
  await page.route(/\/api\/app\/district\?/, (route) =>
    route.fulfill({
      json: {
        zips: ["30030", "30350"], skipped: [], empty: [], total: 3210, truncated: true, left_out: 3208, last_zip: "30350",
        groups: [
          { name: "Maple Ridge Band Boosters Inc", city: "Decatur", zip: "30030", ein: "001234567", kind: "Band boosters", sure: true },
          { name: "Oak Grove Elementary PTA", city: "Atlanta", zip: "30350", ein: "000000001", kind: "PTA", sure: true },
        ],
      },
    }),
  );
  await page.goto("/for-districts");
  await page.waitForLoadState("networkidle");
  await page.locator("#district-zips").fill("30030, 30350");
  await page.getByRole("button", { name: "Gather the groups" }).click();
  await expect(page.locator(".district-count")).toHaveText("3,210 school groups in 2 ZIP codes");
  await expect(page.locator(".district-found")).toContainText("Showing the first 2 of 3,210 groups, in ZIP code order; the list reaches ZIP code 30350. Two shorter ZIP lists bring in the rest.");
  await expect(page.locator(".district-found")).not.toContainText("No school group is on file");
});

test("an entry the firewall sets aside on the district page gets a plain line", async ({ page }) => {
  await page.route(/\/api\/app\/district\?/, (route) => route.fulfill({ status: 403, contentType: "text/html", body: "<html><body><h1>403 Forbidden</h1></body></html>" }));
  await page.goto("/for-districts");
  await page.waitForLoadState("networkidle");
  await page.locator("#district-zips").fill("30030 <script>alert(1)</script>");
  await page.getByRole("button", { name: "Gather the groups" }).click();
  await expect(page.locator(".district-form .list-error")).toHaveText("The site's firewall set that entry aside before the search ran. ZIP codes on their own, such as 30030, 30033, go straight through.");
});

// ---- Kind labels

test("a Parent Teacher Organization is listed as a PTO, and a PTSA stays a PTSA", async ({ page }) => {
  // The DeKalb County set the page offers as its example; the audit's group, the Museum School's, is among its ZIP codes.
  const zips = "30002,30030,30032,30033,30034,30035,30058,30083,30084,30087,30088";
  const lines = (await (await page.request.get(`/api/app/district?zips=${zips}&format=csv`)).text()).split(/\r?\n/).filter(Boolean).slice(1);
  // Each line is name, city, zip, ein, kind, clearly_school; the name is what is left without the last five.
  const nameOf = (l: string) => l.replace(/(,[^,]*){5}$/, "");
  const letters = /\bPT(A|O|SA|SO)\b/i;
  const spelledOut = lines.filter((l) => /parent.teacher.org/i.test(nameOf(l)) && !letters.test(nameOf(l)));
  expect(spelledOut.length, "the set holds a Parent Teacher Organization written out in full").toBeGreaterThan(0);
  for (const l of spelledOut) expect(l, l).toMatch(/,PTO,(yes|check)$/);
  for (const l of lines.filter((x) => /\bPTSA\b/i.test(nameOf(x)))) expect(l, l).toMatch(/,PTSA,(yes|check)$/);
  const museum = lines.find((l) => l.startsWith("Museum School Parent Teacher Organization"));
  if (museum) expect(museum).toMatch(/,PTO,(yes|check)$/);
});

// ---- With scripts off

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });

  test("the two tools that run in the browser say so and link the search that works without it", async ({ page }) => {
    for (const [path, words] of [
      ["/bring-your-list", "Checking a list runs in your browser, so this page needs JavaScript switched on."],
      ["/for-districts", "Gathering a district's groups runs in your browser, so this page needs JavaScript switched on."],
    ] as const) {
      await page.goto(path);
      const note = page.locator(".noscript-note");
      await expect(note, path).toContainText(words);
      await expect(note.getByRole("link", { name: "the group search on the home page" }), path).toHaveAttribute("href", "/#check-search");
    }
    // The search the note links is a plain form, so it works with scripts off.
    await page.goto("/");
    await expect(page.locator("#check-search")).toHaveCount(1);
    await expect(page.locator("form.search-form").first()).toHaveAttribute("action", "/check/results");
  });
});
