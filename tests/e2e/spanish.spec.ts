import { expect, test, type Page } from "@playwright/test";

// The Spanish section: every page links to it, its header and footer read in Spanish, an unknown address under /es
// answers in Spanish, and the Spanish group page carries the years, the message, the sources and a printed code.

/** The language link in the header: in the row on a wide screen, in the menu on a phone. */
async function headerLanguageLink(page: Page, isMobile: boolean, name: "Español" | "English") {
  if (isMobile) {
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /^Men[uú]$/ }).click();
    return page.locator("#mob-sheet").getByRole("link", { name, exact: true });
  }
  return page.locator(".site-header .nav-links.desk").getByRole("link", { name, exact: true });
}

test("every English page links to Spanish from its header and its footer", async ({ page, isMobile }) => {
  for (const [path, twin] of [["/", "/es"], ["/org/sample", "/es/org/sample"], ["/learn", "/es"], ["/check", "/es"], ["/about", "/es"]]) {
    await page.goto(path);
    const top = await headerLanguageLink(page, isMobile, "Español");
    await expect(top, path).toHaveCount(1);
    await expect(top, path).toHaveAttribute("href", twin);
    await expect(top, path).toHaveAttribute("lang", "es");
    await expect(top, path).toHaveAttribute("hreflang", "es");
    const foot = page.locator(".site-footer").getByRole("link", { name: "Español", exact: true });
    await expect(foot, path).toHaveAttribute("href", twin);
    await expect(foot, path).toHaveAttribute("hreflang", "es");
  }
});

test("the language link opens the same group in the other language, and comes back", async ({ page, isMobile }) => {
  await page.goto("/org/sample");
  await (await headerLanguageLink(page, isMobile, "Español")).click();
  await expect(page).toHaveURL(/\/es\/org\/sample$/);
  await expect(page.locator(".status-line")).toContainText("Faltan 2 años");
  const back = await headerLanguageLink(page, isMobile, "English");
  await expect(back).toHaveAttribute("lang", "en");
  await expect(back).toHaveAttribute("hreflang", "en");
  await back.click();
  await expect(page).toHaveURL(/\/org\/sample$/);
  await expect(page.locator(".status-line")).toContainText("2 years missing");
});

test("the home page links to the Spanish side beside the search, and names it for search engines", async ({ page }) => {
  await page.goto("/");
  const link = page.locator(".hero-copy").getByRole("link", { name: "También en español" });
  await expect(link).toHaveAttribute("lang", "es");
  await expect(page.locator('head link[rel="alternate"][hreflang="es"]')).toHaveAttribute("href", /\/es$/);
  await link.click();
  await expect(page).toHaveURL(/\/es$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Third Strike en español");
  await expect(page.locator('head link[rel="alternate"][hreflang="en"]').first()).toHaveAttribute("href", /^https?:\/\/[^/]+\/?$/);
  const map = await (await page.request.get("/sitemap.xml")).text();
  expect(map).toMatch(/<loc>https?:\/\/[^<]+\/es<\/loc>/);
});

test("a Spanish page has a Spanish header and footer", async ({ page, isMobile }) => {
  for (const path of ["/es", "/es/org/sample"]) {
    await page.goto(path);
    const header = page.locator(".site-header");
    await expect(header, path).toHaveAttribute("lang", "es");
    await expect(header.getByRole("link", { name: "Third Strike, inicio" }), path).toHaveAttribute("href", "/es");
    const footer = page.locator(".site-footer");
    await expect(footer, path).toHaveAttribute("lang", "es");
    await expect(footer.getByRole("heading", { name: "En español" }), path).toBeVisible();
    await expect(footer.getByRole("heading", { name: "Acerca de (en inglés)" }), path).toBeVisible();
    await expect(footer, path).toContainText("Hecho para la competencia Amplify Your Ideas");
    await expect(footer.getByRole("link", { name: "Volver arriba" }), path).toHaveAttribute("href", "#main");
    // The English words of the English shell are gone, and a link to an English page says so.
    for (const words of ["Use it", "Understand it", "Back to top", "Check a group"]) await expect(footer, `${path}: ${words}`).not.toContainText(words);
    await expect(footer.getByRole("link", { name: "Privacidad" }), path).toHaveAttribute("hreflang", "en");
    await expect(footer.getByRole("link", { name: "Grupo de ejemplo" }), path).toHaveAttribute("href", "/es/org/sample");

    const nav = isMobile ? page.locator("#mob-sheet") : header.locator(".nav-links.desk");
    if (isMobile) {
      await page.waitForLoadState("networkidle");
      await header.getByRole("button", { name: "Menú", exact: true }).click();
    }
    await expect(nav, path).toHaveAttribute("aria-label", "Principal");
    await expect(nav.getByRole("link", { name: "Grupo de ejemplo" }), path).toHaveAttribute("href", "/es/org/sample");
    const search = nav.getByRole("link", { name: "Buscar un grupo", exact: true });
    await expect(search, path).toHaveAttribute("href", "/es#buscar");
    await expect(search, path).not.toHaveAttribute("hreflang", "en");
    await expect(nav.getByRole("button", { name: "Explicar esta página", exact: true }), path).toBeVisible();
    await expect(nav.getByRole("button", { name: /Cambiar tema/ }), path).toBeVisible();
    await expect(nav, path).not.toContainText("Explain this page");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
    await expect(page.locator("h1"), path).toHaveCount(1);
  }
});

test("the Spanish skip link is the first stop and reads in Spanish", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard path, desktop only");
  await page.goto("/es");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
});

test("the header keeps to one language link, the last stop before the page", async ({ page, isMobile }) => {
  test.skip(isMobile, "the row of links is for wide screens");
  await page.goto("/check");
  const stops = page.locator(".site-header .nav-links.desk").locator("a, button");
  await expect(stops.last()).toHaveText("Español");
  await expect(page.locator(".site-header").getByRole("link", { name: "Español", exact: true })).toHaveCount(1);
  // Each label of the row stays on one line at the laptop width this test runs at.
  const heights = await page.locator(".site-header .nav-links.desk > a").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  expect(Math.max(...heights)).toBeLessThan(40);
});

test("an unknown address under /es answers in Spanish, with status 404", async ({ page }) => {
  for (const path of ["/es/nope", "/es/org", "/es/org/sample/more"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1 }), path).toHaveText("Esta página está en otro lugar");
    await expect(main.locator("section"), path).toHaveAttribute("lang", "es");
    await expect(main.getByRole("link", { name: "Ir al inicio en español" }), path).toHaveAttribute("href", "/es");
    const home = main.getByRole("link", { name: "Ir a la página principal (en inglés)" });
    await expect(home, path).toHaveAttribute("href", "/");
    await expect(home, path).toHaveAttribute("hreflang", "en");
    await expect(page.locator(".site-header"), path).toHaveAttribute("lang", "es");
    await expect(main, path).not.toContainText("This page is somewhere else");
  }
  await page.goto("/es/nope");
  await expect(page).toHaveTitle(/Página no encontrada/);
  // The English side keeps its own page, and a missing group keeps the Spanish group page.
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page is somewhere else");
  const gone = await page.goto("/es/org/000000001");
  expect(gone?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No está entre los grupos cargados");
});

test("the Spanish group page shows the years, with the English page's dates", async ({ page }) => {
  await page.goto("/org/sample");
  const english = await page.locator('section[aria-labelledby="tl-h"] ol.timeline > li').allInnerTexts();
  await page.goto("/es/org/sample");
  const strip = page.locator('section[aria-labelledby="tl-h"]');
  await expect(strip.getByRole("heading", { name: "Año por año" })).toBeVisible();
  const rows = strip.locator("ol.timeline > li");
  await expect(rows).toHaveCount(english.length);
  await expect(rows.first()).toContainText("Año fiscal 2023");
  await expect(rows.first()).toContainText("Presentado");
  await expect(rows.nth(1)).toContainText("Falta");
  await expect(rows.last()).toContainText("Año fiscal 2026");
  await expect(rows.last()).toContainText("Último día");
  await expect(rows.last()).toContainText("Vence el 15 de mayo de 2027, que cae en sábado, así que el último día para presentar es el lunes 17 de mayo de 2027.");
  // On the Spanish page the strip sits between the meaning and the steps.
  const ids = await page.locator(".org-sheet h2[id]").evaluateAll((hs) => hs.map((h) => h.id));
  expect(ids.filter((id) => ["mean-h", "tl-h", "todo-h", "src-h"].includes(id))).toEqual(["mean-h", "tl-h", "todo-h", "src-h"]);
});

test("Enviar a quien presenta fills in the status, the date and the Spanish page", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones open the system share sheet instead of the menu");
  await page.goto("/es/org/sample");
  await page.getByRole("button", { name: "Enviar a quien presenta", exact: true }).click();
  const text = page.getByRole("menuitem", { name: "Mensaje de texto" });
  await expect(text).toBeVisible();
  const href = decodeURIComponent((await text.getAttribute("href")) ?? "");
  expect(href).toMatch(/Faltan 2 años\. Fecha límite: \d{1,2} de mayo de 2027\./);
  expect(href).toMatch(/Los pasos y las fuentes del IRS: https?:\/\/[^ ]+\/es\/org\/sample$/);
  await expect(page.getByRole("menuitem", { name: "Correo electrónico" })).toHaveAttribute("href", /^mailto:\?subject=/);
  await expect(page.getByRole("menuitem", { name: "Copiar el mensaje" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(text).toBeHidden();
  // The English button keeps its English words.
  await page.goto("/org/sample");
  await expect(page.getByRole("button", { name: "Send to the treasurer", exact: true })).toBeVisible();
});

test("the Spanish group page lists its sources and says what the English page adds", async ({ page }) => {
  await page.goto("/es/org/sample");
  const src = page.locator('section[aria-labelledby="src-h"]');
  await expect(src.getByRole("heading", { name: "Compruébelo con el IRS" })).toBeVisible();
  await expect(src).toContainText("El formulario anual más reciente en el archivo es del período que termina en 12/2023.");
  await expect(src.getByRole("link", { name: "Cómo se calculan las fechas" })).toHaveAttribute("href", "/learn");
  await expect(src.getByRole("link", { name: "lista de la e-Postcard" })).toHaveAttribute("href", "https://apps.irs.gov/pub/epostcard/data-download-epostcard.zip");
  await expect(src.getByRole("link", { name: "lista de revocaciones" })).toHaveAttribute("href", "https://apps.irs.gov/pub/epostcard/data-download-revocation.zip");
  await expect(src.getByRole("link", { name: /archivo maestro del IRS/ })).toHaveAttribute("href", /irs\.gov/);
  await expect(src).toContainText(/TAX_PERIOD 202312, FILING_REQ_CD 02, RULING \d{6}/);
  await expect(src.getByRole("link", { name: "página de estado" })).toHaveAttribute("href", "/status");
  await expect(src).toContainText("tiene además los recordatorios por correo, la copia firmada, las respuestas de la e-Postcard listas para copiar y la segunda opinión de la IA.");
  await expect(src.getByRole("link", { name: "página en inglés" })).toHaveAttribute("href", "/org/sample");
  await expect(src.getByRole("link", { name: "Avísenos" })).toHaveAttribute("href", "/about?ein=sample#feedback");
  // Every source link is one the English page has too.
  const esLinks = await src.locator('a[href^="http"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  await page.goto("/org/sample");
  const enLinks = await page.locator('section[aria-labelledby="src-h"] a[href^="http"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  for (const href of esLinks) expect(enLinks, String(href)).toContain(href);
});

test("the printed Spanish sheet carries a code that opens the Spanish page", async ({ page }) => {
  await page.goto("/es/org/sample");
  const code = page.locator(".print-qr");
  await expect(code).toBeHidden();
  await page.emulateMedia({ media: "print" });
  await expect(code.locator("svg")).toBeVisible();
  await expect(code).toContainText("Escanee para abrir esta página en español y añadir la fecha a su calendario.");
  await expect(code).toContainText(/Archivo del IRS del \d{1,2} de [a-z]+ de \d{4}\. [^ ]+\/es\/org\/sample/);
  await expect(page.locator(".site-header")).toBeHidden();
  await expect(page.getByRole("button", { name: "Enviar a quien presenta", exact: true })).toBeHidden();
  // The code sits at the foot of the steps. The years and the letter stay on screen, so the sheet is one page.
  await expect(page.locator('section[aria-labelledby="todo-h"] + .print-qr')).toHaveCount(1);
  await expect(page.locator('section[aria-labelledby="tl-h"]')).toBeHidden();
  await expect(page.getByRole("heading", { name: "Qué hacer ahora" })).toBeVisible();
});

// A Georgia group that files the longer Form 990: its card carries the check, so its column is the tall one.
test("a Spanish sheet with a tall card and both codes is still one sheet", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "paper is checked once, from the desktop browser");
  await page.goto("/es/org/581971535");
  expect((await page.pdf({ format: "Letter" })).toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? [], "without the signed copy").toHaveLength(1);
  await page.evaluate(() => { window.print = () => {}; });
  await page.getByRole("button", { name: "Imprimir la copia", exact: true }).click();
  await expect(page.locator("#print-verify svg")).toHaveCount(1);
  expect((await page.pdf({ format: "Letter" })).toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? [], "with the signed copy").toHaveLength(1);
});

test("the Spanish sheet with both codes, its own and the signed copy's, is one sheet", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "paper is checked once, from the desktop browser");
  await page.goto("/es/org/sample");
  // Stand in for the print dialog, which a test browser cannot close.
  await page.evaluate(() => { (window as unknown as { printed: number }).printed = 0; window.print = () => { (window as unknown as { printed: number }).printed++; }; });
  await page.getByRole("button", { name: "Imprimir la copia", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  const slot = page.locator("#print-verify");
  await expect(slot.locator("svg")).toHaveCount(1);
  await expect(slot).toContainText(/Copia firmada [0-9a-f]{12}/);
  const pdf = await page.pdf({ format: "Letter" });
  expect((pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1);
});

// A Georgia group whose third date is long past: the record has no date to file by and no next due date.
test("a Spanish group page with no date to file by reads whole", async ({ page }) => {
  const res = await page.goto("/es/org/582579281");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "De dónde sale esto" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Enviar a quien presenta", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Añadir al calendario" })).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(/\b(null|undefined|NaN)\b/);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-qr")).toContainText("Escanee para abrir esta página en español, con los pasos y las fuentes del IRS.");
});

// ---- Judge audit 18, December 24

test("the Spanish home page shows a card, the rule and a search that stays in Spanish", async ({ page }) => {
  await page.goto("/es");
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".hero-card")).toContainText("Faltan 2 años");
  await expect(page.locator(".hero-card")).toContainText("17 de mayo de 2027");
  await expect(page.getByRole("heading", { name: "Tres años. Una fecha." })).toBeVisible();
  // The three made-up groups under the search open their Spanish pages.
  const tries = page.locator(".hero-try");
  await expect(tries).toContainText("grupo de ejemplo inventado");
  for (const [name, href] of [["Al día", "/es/org/sample-good"], ["Dos años de atraso", "/es/org/sample"], ["Exención ya cancelada", "/es/org/sample-cancelled"]]) {
    await expect(tries.getByRole("link", { name, exact: true }), name).toHaveAttribute("href", href);
    expect((await page.request.get(href)).status(), href).toBe(200);
  }
  await expect(page.locator(".rule-field")).toHaveCount(4);
  await page.locator("#buscar").fill("mapel ridge band");
  const hit = page.getByRole("listbox", { name: "Grupos que se parecen" }).getByRole("option").filter({ hasText: "Maple Ridge Band Boosters" });
  await expect(hit).toContainText("Faltan 2 años");
  await hit.click();
  await expect(page).toHaveURL(/\/es\/org\/sample$/);
});

test("each page tells a screen reader its language, also after moving between the two", async ({ page, isMobile }) => {
  const html = page.locator("html");
  await page.goto("/");
  await expect(html).toHaveAttribute("lang", "en");
  await (await headerLanguageLink(page, isMobile, "Español")).click();
  await expect(page).toHaveURL(/\/es$/);
  await expect(html).toHaveAttribute("lang", "es");
  await (await headerLanguageLink(page, isMobile, "English")).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(html).toHaveAttribute("lang", "en");
  await page.goto("/es/org/sample");
  await expect(html).toHaveAttribute("lang", "es");
});
