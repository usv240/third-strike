import { expect, test, type Page } from "@playwright/test";

/** A group page keeps four things in view and the rest behind one control. This opens the rest. */
async function openMore(page: Page) {
  const more = page.getByRole("button", { name: /^More about this record/ });
  await page.waitForLoadState("networkidle");
  if ((await more.getAttribute("aria-expanded")) !== "true") await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
}

test("search finds a group from a misspelled name and opens its card", async ({ page }) => {
  await page.goto("/check");
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox", { name: /name, school or EIN/ }).fill("mapel ridge band");
  const hit = page.getByRole("listbox").getByRole("option").filter({ hasText: "Maple Ridge Band Boosters" }).first();
  await expect(hit).toBeVisible();
  await hit.click();
  await expect(page).toHaveURL(/\/org\/sample$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Maple Ridge Band Boosters");
  await expect(page.getByText("File by").first()).toBeVisible();
});

test("Enter on a name with no clear match keeps the list open instead of opening another group", async ({ page }) => {
  await page.goto("/check");
  await page.waitForLoadState("networkidle");
  const box = page.getByRole("combobox", { name: /name, school or EIN/ });
  // Several real groups share this exact name in different states, so none is a clear match.
  await box.fill("Lincoln Elementary PTA");
  await box.press("Enter");
  await expect(page.getByText(/come close.*Pick yours/)).toBeVisible();
  await expect(page).toHaveURL(/\/check$/);
});

test("pressing Check on a shared name keeps the list open to pick from (audit 14)", async ({ page }) => {
  await page.goto("/check");
  await page.waitForLoadState("networkidle");
  const box = page.getByRole("combobox", { name: /name, school or EIN/ });
  await box.fill("Lincoln Elementary PTA");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText(/come close.*Pick yours/)).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page.getByRole("listbox"), "the list is still there to pick from").toBeVisible();
});

test("the district page leaves out 00000 and names a ZIP code with no groups (audit 14)", async ({ page }) => {
  const bad = await page.request.get("/api/app/district?zips=00000");
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error).toMatch(/00000 is not a US ZIP code/);
  const d = await (await page.request.get("/api/app/district?zips=30030,99999")).json();
  expect(d.zips).toEqual(["30030", "99999"]);
  expect(d.empty).toEqual(["99999"]);
  expect(d.groups.every((g: { zip: string }) => g.zip === "30030")).toBe(true);
});

test("adding the city to a shared name opens that city's group (audit 13, gap 244)", async ({ page }) => {
  await page.goto("/check");
  await page.waitForLoadState("networkidle");
  const box = page.getByRole("combobox", { name: /name, school or EIN/ });
  await box.fill("Lincoln Elementary PTA Aberdeen");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/org\/46-?0398062/);
});

test("Enter on a clear name opens that group", async ({ page }) => {
  await page.goto("/check");
  await page.waitForLoadState("networkidle");
  const box = page.getByRole("combobox", { name: /name, school or EIN/ });
  await box.fill("00-1234567");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/org\/sample$/);
});

test("Check on an empty box asks for a name, a school or an EIN", async ({ page }) => {
  await page.goto("/check");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText("Type a name, a school or an EIN.")).toBeVisible();
});

test("the search box comes before its info button in the tab order", async ({ page, isMobile }) => {
  test.skip(isMobile, "Tab order is a keyboard matter");
  await page.goto("/check");
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox", { name: /name, school or EIN/ }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Check", exact: true })).toBeFocused();
});

// A Georgia group that files the longer Form 990, opened by EIN alone so no real name sits in the tests.
test("a group the rule says to check first carries that on its stamp and in its second opinion", async ({ page }) => {
  await page.goto("/org/581971535");
  await expect(page.locator(".card .stamp")).toHaveText("Check, then file");
  // The card says what the check is, in the code-written sentence, before anyone runs the AI.
  await expect(page.locator(".card .check-step")).toContainText(/Form 990 or 990-EZ.*Form 8868.*then file\./);
  await expect(page.locator('section[aria-labelledby="todo-h"] ol')).toContainText("Check first:");
  await expect(page.locator("#second-opinion")).toContainText(/Check this first|Run the second opinion|Could this be wrong/);
});

test("a saved dark theme stays on a page for a group that is not in the files", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.goto("/org/999999999");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Not among the groups loaded");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("a pasted EIN on its own line is read as an EIN", async ({ page }) => {
  await page.goto("/bring-your-list");
  await page.waitForLoadState("networkidle");
  await page.locator("#paste").fill("Oak Grove Elementary PTA\n00-1234567");
  await page.getByRole("button", { name: "Use this list" }).click();
  await page.getByRole("button", { name: /^Check the list/ }).click();
  await expect(page.locator("table.results")).toContainText("Maple Ridge Band Boosters", { timeout: 30_000 });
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
  expect(await page.locator(".list-error").allInnerTexts(), "the list shows no error").toEqual([]);
  await expect(page.getByText(/[1-9]\d* of 30 groups found/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Print \d+ reminder letter/ })).toBeEnabled();
});

test("a list from outside Georgia runs from the Texas preset", async ({ page }) => {
  await page.goto("/bring-your-list");
  await page.waitForLoadState("networkidle");
  const row = page.locator(".presets li").filter({ hasText: "Texas booster clubs" });
  await row.getByRole("button", { name: "Run it" }).click();
  await expect(page.getByText(/150 of 150 groups found/)).toBeVisible({ timeout: 45_000 });
  expect(await page.locator(".list-error").allInnerTexts(), "the list shows no error").toEqual([]);
  const csv = await page.request.get("/api/app/presets/tx-boosters.csv");
  const lines = (await csv.text()).trim().split("\n");
  expect(lines[0]).toBe("name,city,state,ein");
  expect(lines.slice(1).every((l) => l.includes(",TX,")), "every row is in Texas").toBe(true);
});

test("the developer console calls the live API", async ({ page }) => {
  await page.goto("/developers");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.locator(".console-meta .ok")).toHaveText("200", { timeout: 15_000 });
  await expect(page.locator(".console-res pre")).toContainText("Maple Ridge Band Boosters");
});

test("every main page loads with one h1 and no page-level sideways scroll", async ({ page }) => {
  test.setTimeout(120_000); // seventeen pages, some read live data
  for (const path of ["/", "/learn", "/proof", "/proof/method", "/org/sample", "/org/sample-good", "/org/sample-cancelled", "/stack", "/developers", "/bring-your-list", "/for-districts", "/about", "/status", "/change-the-answer", "/tour", "/check", "/es"]) {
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
  await sheet.getByRole("link", { name: "Proof", exact: true }).click();
  await expect(page).toHaveURL(/\/proof$/);
  await expect(sheet).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the landing tour explains the sample card and links onward", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Take the two-minute tour" }).click();
  await expect(page).toHaveURL(/\/tour$/);
  await page.getByRole("link", { name: "read the sample card part by part" }).click();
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
  // Before the next form opens the answer reads "File from January 1"; after that day it reads "File now".
  await expect(page.getByText(/The answer on file after this try: File (now|from January 1)/)).toBeVisible();
  await page.getByRole("button", { name: "Try it: Use the key a browser could hold" }).click();
  await expect(page.getByText("Held by: Grants and row level security.")).toBeVisible({ timeout: 20_000 });
});

test("a try to move the File by date is held by the date rule", async ({ page }) => {
  await page.goto("/change-the-answer");
  await page.getByRole("button", { name: "Try it: Move the File by date by one day" }).click();
  await expect(page.getByText("Held by: The database date rule.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/ERROR 23514: date guard: the rule gives 2027-05-17/)).toBeVisible();
  await expect(page.getByText(/The File by date on the card after this try: May 17, 2027/)).toBeVisible();
});

test("the tour page walks from two years missing to the held answer with no sign-in", async ({ page }) => {
  await page.goto("/tour");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("2 years missing").first()).toBeVisible();
  await expect(page.getByText("May 17, 2027").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Try to change it yourself" })).toBeVisible();
  await expect(page.getByText(/answers changed in [\d,]+ tries/)).toBeVisible();
  await expect(page.getByText(/school parent groups and booster clubs/)).toBeVisible();
});

test("a group in any state gets its date from two answers", async ({ page }) => {
  await page.goto("/check#any-state");
  const box = page.locator(".any-state");
  await expect(box).toBeVisible();
  await box.getByLabel(/Month the group.s tax year ends/).selectOption("12");
  await box.getByLabel("Last tax year it filed for ended in").selectOption("2023");
  await expect(box.getByText("2 years missing")).toBeVisible();
  await expect(box.locator(".any-date")).toHaveText("Monday, May 17, 2027");
});

test("a missing page has its own title", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page).toHaveTitle(/Page not found/);
});

test("the first Tab on the home page leads straight to the group search", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard path, desktop only");
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to the group search" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("combobox", { name: "Check your group" })).toBeFocused();
});

test("the sample card names the day its next form opens, until that day", async ({ page }) => {
  await page.goto("/org/sample");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const card = page.getByRole("article").first();
  if (today < "2027-01-01") {
    await expect(card.getByText("File from Jan 1")).toBeVisible();
    await expect(card.getByText("The tax year 2026 form opens on January 1, 2027, the day after that year ends.")).toBeVisible();
  } else {
    await expect(card.getByText("File now")).toBeVisible();
    await expect(card.getByText(/form opens on/)).toHaveCount(0);
  }
});

test("a group with a date to file by offers email reminders, and the API checks the address first", async ({ page }) => {
  await page.goto("/org/sample");
  const form = page.getByRole("region", { name: /Email me before the date/ });
  await expect(form.getByLabel("Email address")).toBeVisible();
  await expect(form.getByRole("button", { name: "Send me reminders" })).toBeVisible();
  await expect(form).toContainText("Amazon SNS");
  const bad = await page.request.post("/api/app/remind", { data: { ein: "sample", email: "not-an-email" } });
  expect(bad.status()).toBe(400);
});

test("a district gathers its school groups from ZIP codes and checks each one", async ({ page }) => {
  await page.goto("/for-districts");
  await expect(page.getByRole("heading", { level: 1, name: "For districts and councils" })).toBeVisible();
  // A parent body is told what the page does for the new group exemption terms, and what it does not.
  const parent = page.locator('section[aria-labelledby="parent-h"]');
  await expect(parent).toContainText("It helps with the filing check only");
  await expect(parent).toContainText("It does not meet the rule for you.");
  await expect(parent.getByRole("link", { name: "IRS Revenue Procedure 2026-8 (PDF)" })).toHaveAttribute("href", "https://www.irs.gov/pub/irs-drop/rp-26-08.pdf");
  await page.getByRole("button", { name: "Try a set of DeKalb County ZIP codes" }).click();
  await expect(page.locator(".district-count")).toContainText("in 11 ZIP codes", { timeout: 15000 });
  await expect(page.getByText(/read clearly as school groups and start ticked/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible({ timeout: 20000 });
  // Clear school names start ticked and unclear ones unticked; letters and the CSV follow the ticks.
  await expect(page.getByText(/ticked for the letters and the CSV/)).toBeVisible({ timeout: 30000 });
  const boxes = page.getByRole("checkbox", { name: /^Include / });
  expect(await boxes.count()).toBeGreaterThan(10);
  const first = boxes.first();
  const before = await first.isChecked();
  await first.click();
  expect(await first.isChecked()).toBe(!before);
  const bad = await page.request.get("/api/app/district?zips=30030,abcde,3003");
  expect((await bad.json()).skipped).toEqual(["abcde", "3003"]);
  const csv = await page.request.get("/api/app/district?zips=30030&format=csv");
  expect((await csv.text()).split("\n")[0]).toContain("name,city,zip,ein,kind,clearly_school");
  // An education foundation for another cause starts unticked; the city's own school fund starts ticked.
  const dekalb = (await (await page.request.get("/api/app/district?zips=30030,30034,30087&format=csv")).text()).split(/\r?\n/);
  const line = (name: string) => dekalb.find((l) => l.startsWith(name))?.trim() ?? "";
  expect(line("Decatur Education Foundation")).toMatch(/,School foundation,yes$/);
  expect(line("Shriners Education Foundation")).toMatch(/,Foundation,check$/);
  expect(line("Pritam Adhikari Education Foundation")).toMatch(/,Foundation,check$/);
});

test("the handover note is offered on a group page, and the API checks the EIN first", async ({ page }) => {
  const bad = await page.request.post("/api/app/handover", { data: { ein: "x" } });
  expect(bad.status()).toBe(400);
  await page.goto("/org/sample");
  await expect(page.getByRole("heading", { name: "A note for the next treasurer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Write the handover note" })).toBeVisible();
});

test("the tamper log reads one stored try back from the database", async ({ page }) => {
  const bad = await page.request.get("/api/app/tamper?log=abc");
  expect(bad.status()).toBe(400);
  const one = await page.request.get("/api/app/tamper?log=1");
  expect([200, 404]).toContain(one.status());
  if (one.status() === 200) expect((await one.json()).stored).toMatchObject({ log_id: 1 });
});

test("the reminders' match to the IRS file is on record, and the status page shows it", async ({ page }) => {
  const r = await page.request.get("/api/app/remind/follow");
  expect(r.status()).toBe(200);
  const f = (await r.json()).follow;
  if (f) expect(f.as_of).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await page.goto("/status");
  await expect(page.locator("dt", { hasText: "Email reminders" })).toBeVisible();
});

test("the site says which source it was built from", async ({ page }) => {
  const r = await page.request.get("/api/version");
  expect((await r.json()).source).toMatch(/^[0-9a-f]{16}$/);
});

test("Report a wrong date opens the corrections form with that kind chosen", async ({ page }) => {
  await page.goto("/org/sample");
  await page.getByRole("link", { name: "Report a wrong date" }).click();
  await expect(page).toHaveURL(/kind=wrong_date/);
  await expect(page.getByRole("radio", { name: "The date looks wrong" })).toBeChecked();
});

test("the home page leads with the result of the test", async ({ page }) => {
  await page.goto("/");
  const proof = page.locator(".hero-proof");
  await expect(proof).toContainText("75%");
  await expect(proof).toContainText("of the 2,570 Georgia groups");
  await expect(proof).toContainText("The usual three-year count finds 42%.");
  await expect(proof).not.toContainText("exact day");
  await expect(proof).toHaveAttribute("href", "/proof");
});

test("the home page offers three made-up groups to open, and each opens with its answer", async ({ page }) => {
  await page.goto("/");
  const tries = page.locator(".hero-try");
  await expect(tries).toContainText("made-up sample group");
  for (const [name, href, words] of [
    ["On track", "/org/sample-good", "0 of 3 missing"],
    ["Two years behind", "/org/sample", "2 years missing"],
    ["Already cancelled", "/org/sample-cancelled", "Status cancelled"],
  ]) {
    await expect(tries.getByRole("link", { name, exact: true }), name).toHaveAttribute("href", href);
    // The answer is in the page the server sends, before any script runs.
    const html = await (await page.request.get(href)).text();
    expect(html, href).toContain(words);
    expect(html, href).toMatch(/made-up/);
  }
});

test("the home page says what to check in two minutes, and no video link shows until there is a video", async ({ page }) => {
  await page.goto("/");
  const band = page.locator('section[aria-labelledby="check-h"]');
  await expect(band.getByRole("heading", { name: "Check it in two minutes" })).toBeVisible();
  // Four numbered steps, each with the made-up sample group already filled in. No real group is named.
  const steps = band.locator("ol.check-list > li");
  await expect(steps).toHaveCount(4);
  for (const href of ["/check/results?q=Maple%20Ridge%20Band%20Boosters", "/org/sample", "/proof", "/change-the-answer?try=invent#try-invent"]) {
    await expect(band.locator(`a[href="${href}"]`), href).toHaveCount(1);
  }
  await expect(band).toContainText("75% (1,926 of 2,570)");
  await expect(steps.first()).toContainText('Maple Ridge Band Boosters Inc in Maple Ridge, GA at the top of the list, tagged "2 years missing"');
  // The last step is the one to try to break, with the database's own words under it.
  await expect(steps.last()).toContainText("code 23514");
  await expect(steps.last().locator("code")).toHaveText('verdict guard: the measured rule gives "file_now" for group 1234567, so "all_clear" was kept out');
  await expect(page.getByRole("link", { name: /Watch the .*video/ })).toHaveCount(0);
});

test("each step of the two-minute check lands on its screen with the sample group filled in", async ({ page }) => {
  // Step 1: the search, already run for the sample group.
  await page.goto("/check/results?q=Maple%20Ridge%20Band%20Boosters");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Maple Ridge Band Boosters");
  // The sample group is the first row, whatever real groups with close names follow it on a full database.
  const row = page.locator("ul.result-links > li").first();
  await expect(row.getByRole("link")).toHaveText("Maple Ridge Band Boosters Inc");
  await expect(row.getByRole("link")).toHaveAttribute("href", "/org/sample");
  await expect(row).toContainText("Maple Ridge, GA");
  await expect(row).toContainText("2 years missing");
  // Step 4: the try that stores a made-up answer, open with its last logged result. Nothing is sent to open it.
  let sent = 0;
  page.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/api/app/tamper")) sent += 1; });
  await page.goto("/change-the-answer?try=invent#try-invent");
  const tried = page.locator("#try-invent");
  await expect(tried.getByRole("heading", { name: "Invent a third answer: all clear" })).toBeVisible();
  await expect(tried).toBeInViewport();
  // A database that has never seen this try has nothing to open; the step then starts from the button.
  if (await tried.locator(".try-result").count()) {
    await expect(tried.locator(".stamp.held")).toHaveText("Held");
    await expect(tried).toContainText("Held by: The database rule.");
    await expect(tried).toContainText("code 23514, check_violation");
    await expect(tried).toContainText("From the log");
    await expect(tried).toContainText("Press Try again to run it live.");
    await expect(tried).toContainText(/Recorded on [A-Z][a-z]+ \d{1,2}, \d{4}\./);
    await expect(tried).not.toContainText("live tries are used up");
  }
  // The other tries stay closed, and a try that calls the AI never opens from a link.
  await expect(page.locator(".try-result")).toHaveCount(await tried.locator(".try-result").count());
  expect(sent, "opening the page runs nothing").toBe(0);
  await page.goto("/change-the-answer?try=ask_ai");
  await expect(page.locator(".try-result")).toHaveCount(0);
});

test("groups outside Georgia are loaded: school groups, youth leagues and groups close to their date", async ({ page }) => {
  const r = await page.request.get("/api/v1/stats?state=CA", { headers: { authorization: "Bearer ts_demo_shared" } });
  expect(r.status()).toBe(200);
  const s = await r.json();
  expect(s.scope).toBe("part");
  expect(s.total).toBeGreaterThan(10000);
  expect(s.in_irs_file).toBeGreaterThan(s.total);
  const ga = await (await page.request.get("/api/v1/stats", { headers: { authorization: "Bearer ts_demo_shared" } })).json();
  expect(ga.state).toBe("GA");
  expect(ga.scope).toBe("full");
  const hits = (await (await page.request.get("/api/app/search?q=little%20league%20california")).json()).results as { state: string }[];
  expect(hits.some((h) => h.state === "CA")).toBe(true);
  await page.goto("/status");
  await expect(page.locator("dt", { hasText: "Groups loaded" })).toBeVisible();
});

test("a signed copy of a card is checked in the browser against the KMS public key", async ({ page }) => {
  const key = await (await page.request.get("/api/v1/signing-key")).json();
  expect(key.curve).toBe("P-256");
  await page.goto("/org/sample");
  await openMore(page);
  await page.getByRole("button", { name: "Get a signed copy" }).click();
  await page.getByRole("link", { name: "Open the signed copy" }).click();
  await expect(page).toHaveURL(/\/verify\/[0-9a-f]{64}$/);
  await expect(page.locator("[data-verify]")).toHaveAttribute("data-verify", "good", { timeout: 15000 });
  await expect(page.locator(".verify-lines")).toContainText("third-strike-card v1");
  await expect(page.locator("[data-verify]")).toContainText("matches the copy in the public repository");
});

test("the IRS watch takes only a report signed with the site's key", async ({ page }) => {
  const r = await page.request.post("/api/app/irs-watch", { data: { report: JSON.stringify({ checked_at: new Date().toISOString(), files: [] }), signature: "MEUCIQ==" } });
  expect([401, 503]).toContain(r.status());
});

test("Send to the treasurer fills in the group's status, date and page", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones open the system share sheet instead of the menu");
  await page.goto("/org/sample");
  await page.getByRole("button", { name: "Send to the treasurer", exact: true }).click();
  const text = page.getByRole("menuitem", { name: "Text message" });
  await expect(text).toBeVisible();
  const href = decodeURIComponent((await text.getAttribute("href")) ?? "");
  expect(href).toContain("2 years missing. File by ");
  expect(href).toMatch(/The steps and the IRS sources: https?:\/\/[^ ]+\/org\/sample$/);
  await expect(page.getByRole("menuitem", { name: "Email" })).toHaveAttribute("href", /^mailto:\?subject=/);
  await page.keyboard.press("Escape");
  await expect(text).toBeHidden();
});

test("the Spanish page gives the same answer and date, in Spanish", async ({ page }) => {
  await page.goto("/org/sample");
  await page.getByRole("link", { name: "Ver esta página en español" }).click();
  await expect(page).toHaveURL(/\/es\/org\/sample$/);
  await expect(page.locator("[lang=es]").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Maple Ridge Band Boosters Inc");
  await expect(page.locator(".status-line")).toContainText("Faltan 2 años");
  await expect(page.locator(".card .date")).toHaveText(/^\d{1,2} de mayo de 2027$/);
  await expect(page.getByRole("heading", { name: "Qué hacer ahora" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Carta para quien presenta" })).toBeVisible();
  const sms = decodeURIComponent((await page.getByRole("link", { name: "Mensaje de texto" }).getAttribute("href")) ?? "");
  expect(sms).toMatch(/Fecha límite: \d{1,2} de mayo de 2027\. Los pasos: https?:\/\/[^ ]+\/es\/org\/sample$/);
  await page.getByRole("link", { name: "English version" }).click();
  await expect(page).toHaveURL(/\/org\/sample$/);
});

test("the printed carbon copy carries a code that opens the signed copy", async ({ page }) => {
  await page.goto("/org/sample");
  // Stand in for the print dialog, which a test browser cannot close.
  await page.evaluate(() => { (window as unknown as { printed: number }).printed = 0; window.print = () => { (window as unknown as { printed: number }).printed++; }; });
  await page.getByRole("button", { name: "Print the carbon copy", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  const slot = page.locator("#print-verify");
  await expect(slot.locator("svg")).toHaveCount(1);
  await expect(slot).toContainText(/Signed copy [0-9a-f]{12}/);
  await page.emulateMedia({ media: "print" });
  await expect(slot.locator("svg")).toBeVisible();
  await expect(page.getByRole("button", { name: "Print the carbon copy", exact: true })).toBeHidden();
});

// ---- judge audit 15

test("the sample's exact name opens the sample, and a search with no letters is answered at once", async ({ page }) => {
  const hits = (await (await page.request.get("/api/app/search?q=Maple%20Ridge%20Band%20Boosters")).json()).results as { display_name: string; matched: string }[];
  expect(hits[0].display_name).toContain("Maple Ridge Band Boosters");
  expect(hits[0].matched).toBe("words");
  for (const q of ["...", "%25%25%25%25____"]) {
    const r = await page.request.get(`/api/app/search?q=${q}`);
    expect(r.status()).toBe(200);
    expect((await r.json()).results).toEqual([]);
  }
});

test("a district's ZIP codes are gathered for sets of five and of forty", async ({ page }) => {
  const five = await page.request.get("/api/app/district?zips=30030,30033,30032,30034,30035");
  expect(five.status()).toBe(200);
  expect((await five.json()).groups.length).toBeGreaterThan(20);
  const forty = Array.from({ length: 40 }, (_, i) => 30301 + i).join(",");
  const r = await page.request.get(`/api/app/district?zips=${forty}`);
  expect(r.status()).toBe(200);
  expect((await r.json()).zips.length).toBeGreaterThan(30);
});

test("a reinstated group reads as restored, and a third date long past asks for a look at the IRS record", async ({ page }) => {
  await page.goto("/org/202025701");
  await expect(page.locator("body")).toContainText(/Status restored in [A-Z][a-z]+ 20\d\d/);
  await expect(page.locator("body")).toContainText("First form due");
  await expect(page.locator("body")).not.toContainText("Last day passed");
  await page.goto("/org/582579281");
  await expect(page.locator("body")).toContainText("still on the IRS list");
  await expect(page.getByRole("link", { name: "Tax Exempt Organization Search" }).first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Last day passed");
});

test("a code with no signed copy says so, and a malformed Origin gets a plain refusal", async ({ page }) => {
  await page.goto(`/verify/${"0".repeat(64)}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No signed copy has this code");
  await page.goto("/verify/abc");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No signed copy has this code");
  const r = await page.request.post("/api/app/keys/starter", { headers: { origin: "not a url" } });
  expect(r.status()).toBe(403);
});

test("a group page prints on one sheet, in English and in Spanish", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "paper is checked once, from the desktop browser");
  for (const path of ["/org/sample", "/es/org/sample", "/org/582579281", "/org/202025701"]) {
    await page.goto(path);
    const pdf = await page.pdf({ format: "Letter" });
    expect((pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length, path).toBe(1);
  }
});

test("the search form has a page to go to with scripts off, and the Spanish side has its own way in", async ({ page }) => {
  await page.goto("/check/results?q=Maple%20Ridge%20Band%20Boosters");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Groups matching Maple Ridge Band Boosters");
  await expect(page.locator(".result-links a").first()).toHaveAttribute("href", "/org/sample");
  await page.goto("/check/results?q=...");
  await expect(page.locator("main")).toContainText("No match among the groups loaded");
  await page.goto("/check");
  await expect(page.locator("form.search-form")).toHaveAttribute("action", "/check/results");
  await page.goto("/es");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Third Strike en español");
  const gone = await page.goto("/es/org/000000001");
  expect(gone?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No está entre los grupos cargados");
});

test("postcodes from another country get a line saying what the district tool reads", async ({ page }) => {
  await page.goto("/for-districts");
  await page.locator("#district-zips").fill("SW1A 1AA, K1A 0B1");
  await expect(page.locator(".district-form")).toContainText("This tool reads US ZIP codes, five digits each");
});

test("the status page says how the next data release stands against the live site", async ({ page, request }) => {
  const r = await request.get("/api/app/release-summary");
  expect(r.status()).toBe(200);
  const s = (await r.json()) as { groups: number; checksum: string; by_label: Record<string, number>; by_state: Record<string, number> };
  expect(s.checksum).toMatch(/^[0-9a-f]{16}$/);
  // Every group has exactly one label and one state, so both breakdowns add up to the total.
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  expect(sum(s.by_label)).toBe(s.groups);
  expect(sum(s.by_state)).toBe(s.groups);
  await page.goto("/status");
  // While it streams, the page also holds the finished row in a hidden part, so only the row on screen is read.
  const row = page.locator(".health-row", { hasText: "Next release" }).filter({ visible: true });
  // The row streams in after the page, since it asks the preview site; on a first visit that takes a few seconds.
  await expect(row).toContainText("loaded into the preview site first", { timeout: 30_000 });
  await expect(row).toContainText(/Preview and live agree|A build is waiting for review|A build is held for a closer look|Loaded into preview first/);
});

test("a state typed after the name puts that state's groups first", async ({ page }) => {
  await page.goto("/check/results?q=band%20boosters%20georgia");
  await expect(page.locator("main")).toContainText("Groups in Georgia come first.");
  const places = await page.locator(".result-links li .t-small").allInnerTexts();
  expect(places.length).toBeGreaterThan(5);
  for (const p of places.slice(0, 5)) expect(p).toContain(", GA");
});

// ---- Judge audit 18, December 24

test("the second group in the home page's list opens with a click", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.locator("#check-search").fill("Lincoln Elementary PTA");
  const second = page.getByRole("listbox").getByRole("option").nth(1);
  await expect(second).toBeVisible();
  const ein = (await second.innerText()).match(/EIN (\d\d-\d{7})/)?.[1].replace("-", "");
  // click() needs the row itself to take the press, so a panel lying over the list fails here.
  await second.click();
  await expect(page).toHaveURL(new RegExp(`/org/${ein}$`));
});

test("a name typed before the page's script has loaded is still searched", async ({ page }) => {
  // A slow phone: the page is on screen and the script arrives three seconds later.
  let hold = true;
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    while (hold) await new Promise((ok) => setTimeout(ok, 50));
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  const box = page.locator("#check-search");
  await box.fill("mapel ridge band");
  hold = false;
  const hit = page.getByRole("listbox").getByRole("option").filter({ hasText: "Maple Ridge Band Boosters" });
  await expect(hit).toBeVisible({ timeout: 20_000 });
  await hit.click();
  await expect(page).toHaveURL(/\/org\/sample$/);
});

test("a typed apostrophe finds the same groups as the IRS spelling", async ({ page }) => {
  const eins = async (q: string) => {
    const r = await page.request.get(`/api/app/search?q=${encodeURIComponent(q)}`);
    return ((await r.json()).results as { ein: number }[]).map((x) => x.ein);
  };
  const plain = await eins("St Marys PTO");
  expect(plain.length).toBeGreaterThan(0);
  expect(await eins("St. Mary's PTO"), "straight apostrophe").toEqual(plain);
  expect(await eins("St. Mary\u2019s PTO"), "curly apostrophe, as a phone types it").toEqual(plain);
});

test("the proof page opens with its result", async ({ page, isMobile }) => {
  await page.goto("/proof");
  const lead = page.locator("#figures .figure-lead");
  await expect(lead).toContainText("75%");
  await expect(lead).toContainText("1,926 of 2,570");
  await expect(lead).toContainText("The usual three-year count finds 42% (1,080 of 2,570).");
  const box = await lead.boundingBox();
  expect(box!.y, "the result starts on the first screen").toBeLessThan(page.viewportSize()!.height);
  if (isMobile) await expect(page.locator(".read-jump nav")).toBeHidden();
  // Each share has its count and its test beside it, and the exact-day count is not a headline.
  const figures = page.locator("#figures");
  await expect(figures).toContainText("November 2024 test");
  await expect(figures).toContainText("1,928 of 3,042");
  await expect(figures).toContainText("135 days");
  await expect(figures).not.toContainText("exact day");
  await expect(page.locator("#try")).toContainText("System limitations cause some inaccurate revocation dates.");
  // Every measured figure has its sample, its date and its command, and a reading under target is in the list.
  // On a phone the first four are open and the rest come with one press.
  if (isMobile) await page.getByRole("button", { name: "Show the other 9 figures" }).click();
  const measured = page.locator("#measured");
  await expect(measured.locator("ul.measured > li")).toHaveCount(13);
  await expect(measured).toContainText("python -I pipeline/analysis/backtest_ab.py <data>");
  await expect(measured).toContainText("0 of 600");
  await expect(measured).toContainText("node scripts/roles-check.mjs --local");
  await expect(measured.locator("li.miss")).toHaveCount(1);
  await expect(measured.locator("li.miss")).toBeVisible();
  await expect(measured).toContainText("73% to 77%");
  await expect(page.locator("#worth")).toContainText("$530,200");
  await expect(measured.locator("li.miss").first()).toContainText("94.19% against a target of 95%");
  await expect(measured).toContainText("25 server errors in 5,934 requests");
  await expect(measured.locator('a[href="/status"]')).toHaveCount(3);
  await page.getByRole("link", { name: "Read the method and limits" }).click();
  await expect(page).toHaveURL(/\/proof\/method$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Method and limits");
  await expect(page.locator("#limits")).toContainText("System limitations cause some inaccurate revocation dates.");
  await expect(page.locator("#found-and-fixed a")).toHaveAttribute("href", /docs\/found-and-fixed\.md$/);
});

test("the top row has four links, and the rest are in the footer", async ({ page, isMobile }) => {
  test.skip(isMobile, "the row of links is for wide screens");
  await page.goto("/about");
  const row = page.locator(".site-header .nav-links.desk > a");
  await expect(row).toHaveText(["Check a group", "For districts and councils", "Proof", "How it is built", "Español"]);
  const footer = page.locator(".site-footer");
  for (const name of ["Learn", "Developers", "Try to change the answer", "Method and limits"]) await expect(footer.getByRole("link", { name, exact: true }), name).toHaveCount(1);
  await expect(footer).toContainText("Made for the Amplify Your Ideas competition.");
  await expect(page.locator("#new")).toContainText("990.tax");
});

test("the stack page lists each service next to its one job", async ({ page }) => {
  await page.goto("/stack");
  const rows = page.locator("#jobs tbody tr");
  await expect(rows).toHaveCount(9);
  await expect(rows.first()).toContainText("AWS Amplify Hosting");
  await expect(page.locator("#jobs")).toContainText(/Holds [\d,]+ groups and the date rule/);
  await expect(page.locator("main")).not.toContainText(/canary|gradual rollout|automatic rollback|Amplify Storage/i);
});

test("an i button always sits on the line of the words it explains", async ({ page }) => {
  for (const path of ["/", "/change-the-answer", "/org/sample", "/es/org/sample"]) {
    await page.goto(path);
    const alone = await page.evaluate(() => {
      const out: string[] = [];
      for (const b of document.querySelectorAll<HTMLElement>("main .info-btn")) {
        const r = b.getBoundingClientRect();
        const block = b.closest("p,h1,h2,h3,h4,dt,dd,li,summary,td,th,figcaption");
        if (!r.width || !block) continue;
        const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let beside = false;
        while (walk.nextNode()) {
          const t = walk.currentNode;
          if (b.contains(t) || !/[^\s\u2060]/.test(t.textContent ?? "")) continue;
          range.selectNodeContents(t);
          for (const q of range.getClientRects()) {
            const mid = (q.top + q.bottom) / 2;
            if (mid > r.top - 4 && mid < r.bottom + 4 && q.left < r.left) beside = true;
          }
        }
        if (!beside) out.push(b.dataset.info ?? "");
      }
      return out;
    });
    expect(alone, path).toEqual([]);
  }
});

// A Minnesota group on the longer Form 990: its steps and its ready answers name one tax year between them.
test("the steps and the ready answers on a group page name the same tax year", async ({ page }) => {
  for (const path of ["/org/sample", "/org/814132229"]) {
    const res = await page.goto(path);
    if (res?.status() === 404) continue; // a local copy may hold Georgia only
    const steps = await page.locator('section[aria-labelledby="todo-h"]').innerText();
    const answers = page.locator('section[aria-labelledby="pc-h"]');
    if (!(await answers.count())) continue;
    await openMore(page);
    const year = (await answers.innerText()).match(/Tax year\s+(\d{4})/)?.[1];
    expect(year, path).toBeTruthy();
    expect(steps, path).toContain(`tax year ${year}`);
  }
});

test("a phone opens long detail on request, and a wide screen always shows it", async ({ page, isMobile }) => {
  await page.goto("/stack");
  const fold = page.locator("#services .phone-fold").first();
  const body = fold.locator(".phone-fold-body");
  const button = fold.locator(".phone-fold-btn");
  if (!isMobile) {
    await expect(body).toBeVisible();
    await expect(button).toBeHidden();
    return;
  }
  await expect(body).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await button.click();
  await expect(body).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(button).toHaveText(/^Hide/);
});
