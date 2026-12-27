import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { SHELL, langOf, otherLanguage, type ShellLink } from "@/components/shell/lang";

describe("which language a page is in", () => {
  it("reads every address under /es as Spanish and the rest as English", () => {
    expect(langOf("/es")).toBe("es");
    expect(langOf("/es/org/sample")).toBe("es");
    expect(langOf("/es/no-such-page")).toBe("es");
    expect(langOf("/")).toBe("en");
    expect(langOf("/org/sample")).toBe("en");
    // An English address that only starts with the same two letters.
    expect(langOf("/essay")).toBe("en");
    expect(langOf(null)).toBe("en");
    expect(langOf(undefined)).toBe("en");
  });
});

describe("the language link", () => {
  it("leads from an English page to its Spanish twin, and says Español", () => {
    expect(otherLanguage("/")).toEqual({ href: "/es", lang: "es", label: "Español" });
    expect(otherLanguage("/org/sample")).toEqual({ href: "/es/org/sample", lang: "es", label: "Español" });
    expect(otherLanguage("/org/461234567").href).toBe("/es/org/461234567");
    expect(otherLanguage("/org/461234567/").href).toBe("/es/org/461234567");
  });
  it("leads to the Spanish home page from an English page that has no twin", () => {
    for (const p of ["/learn", "/check", "/check/results", "/proof", "/about", "/org", "/org/sample/more", "/verify/abc", null]) {
      expect(otherLanguage(p).href, String(p)).toBe("/es");
    }
  });
  it("leads from a Spanish page to its English twin, and says English", () => {
    expect(otherLanguage("/es")).toEqual({ href: "/", lang: "en", label: "English" });
    expect(otherLanguage("/es/")).toEqual({ href: "/", lang: "en", label: "English" });
    expect(otherLanguage("/es/org/sample")).toEqual({ href: "/org/sample", lang: "en", label: "English" });
    expect(otherLanguage("/es/org/461234567").href).toBe("/org/461234567");
  });
  it("leads to the English home page from a Spanish address that has no twin", () => {
    expect(otherLanguage("/es/no-such-page").href).toBe("/");
    expect(otherLanguage("/es/org").href).toBe("/");
    expect(otherLanguage("/es/org/sample/more").href).toBe("/");
  });
  it("comes back to where it started", () => {
    for (const p of ["/", "/org/sample", "/es", "/es/org/461234567"]) {
      expect(otherLanguage(otherLanguage(p).href).href).toBe(p);
    }
  });
});

/** Every string a visitor reads in the header and the footer of one language. */
function words(lang: "en" | "es"): string[] {
  const w = SHELL[lang];
  const links: ShellLink[] = [w.home, ...w.nav, ...w.footer.columns.flatMap((c) => c.links)];
  return [
    ...links.map((l) => l.label), w.navLabel, w.englishMark, w.menu.open, w.menu.close, w.skip, w.explain,
    ...Object.values(w.theme), w.themeLabel(w.theme.light), ...w.footer.columns.map((c) => c.title),
    ...w.footer.notes, w.footer.licence, w.footer.credits, w.footer.top,
  ];
}

describe("the words of the header and the footer", () => {
  it("keep to the copy rules in both languages: no dashes, middle dots or emoji", () => {
    for (const lang of ["en", "es"] as const) {
      for (const s of words(lang)) expect(s, s).not.toMatch(/[\u2012-\u2015\u00b7\u2022]|\p{Extended_Pictographic}/u);
    }
  });
  it("give the Spanish shell a Spanish word for each English one", () => {
    const en = SHELL.en, es = SHELL.es;
    for (const [a, b] of [[en.navLabel, es.navLabel], [en.menu.open, es.menu.open], [en.menu.close, es.menu.close], [en.skip, es.skip], [en.explain, es.explain], [en.footer.top, es.footer.top]]) {
      expect(b).not.toBe(a);
    }
    expect(es.footer.notes).toHaveLength(en.footer.notes.length);
    expect(es.themeLabel(es.theme.dark)).toBe("Tema: Oscuro. Cambiar tema");
  });
  it("marks every Spanish link to a page written only in English, and no link to a Spanish page", () => {
    const es = SHELL.es;
    expect(es.englishMark).toBe("(en inglés)");
    for (const l of es.nav) expect(Boolean(l.english), l.href).toBe(!langOfHref(l.href));
    for (const c of es.footer.columns) {
      for (const l of c.links) expect(Boolean(c.english), l.href).toBe(!langOfHref(l.href));
    }
    expect(langOf(es.home.href)).toBe("es");
  });
  it("keeps every English page of the English footer within reach of the Spanish footer", () => {
    const esHrefs = new Set(SHELL.es.footer.columns.flatMap((c) => c.links.map((l) => l.href)));
    for (const l of SHELL.en.footer.columns.flatMap((c) => c.links)) {
      // The sample group and the state map have Spanish pages, so the Spanish footer links to those.
      expect(esHrefs.has(["/org/sample", "/map"].includes(l.href) ? `/es${l.href}` : l.href), l.href).toBe(true);
    }
  });
});

describe("the sitemap", () => {
  it("lists the Spanish home page, and pairs it with the English one", () => {
    const pages = sitemap();
    const es = pages.find((p) => p.url.endsWith("/es"));
    const home = pages.find((p) => p.priority === 1);
    expect(es).toBeDefined();
    expect(es?.alternates?.languages?.en).toBe(`${home?.url}/`);
    expect(home?.alternates?.languages?.es).toBe(es?.url);
    // The twin of each page in the pair is where the language link leads.
    expect(otherLanguage("/").href).toBe(new URL(es!.url).pathname);
  });
});

function langOfHref(href: string): boolean {
  return langOf(href) === "es";
}
