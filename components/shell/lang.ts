// Which language a page is in, the same page in the other language, and the words of the header and the footer in
// both. Pure and free of imports, so the header loads only this and the tests run it without a browser.

export type Lang = "en" | "es";

/** Every address under /es is Spanish; the rest of the site is English. */
export function langOf(path: string | null | undefined): Lang {
  const p = (path ?? "/").replace(/[?#].*$/, "");
  return p === "/es" || p.startsWith("/es/") ? "es" : "en";
}

/**
 * Where the language link leads from a page: the same page in the other language. The home page and each group page
 * have a twin; from any other page the link leads to the other language's home page.
 */
export function otherLanguage(path: string | null | undefined): { href: string; lang: Lang; label: string } {
  const p = (path ?? "/").replace(/\/+$/, "") || "/";
  if (langOf(p) === "es") {
    const group = /^\/es\/org\/([^/]+)$/.exec(p);
    return { href: group ? `/org/${group[1]}` : "/", lang: "en", label: "English" };
  }
  const group = /^\/org\/([^/]+)$/.exec(p);
  return { href: group ? `/es/org/${group[1]}` : "/es", lang: "es", label: "Español" };
}

/** A link in the header or the footer. `english` marks a Spanish label whose page exists only in English. */
export type ShellLink = { href: string; label: string; english?: boolean; external?: boolean };
/** A footer column. `english` marks a Spanish column whose pages all exist only in English. */
export type ShellColumn = { title: string; english?: boolean; links: ShellLink[] };

type Words = {
  home: ShellLink;
  navLabel: string;
  nav: ShellLink[];
  /** Shown after a Spanish label that leads to an English page. */
  englishMark: string;
  menu: { open: string; close: string };
  skip: string;
  explain: string;
  theme: { light: string; dark: string; system: string };
  themeLabel: (name: string) => string;
  footer: { columns: ShellColumn[]; notes: string[]; licence: string; credits: string; top: string };
};

const REPO = process.env.NEXT_PUBLIC_REPO_URL ?? "/about#source";

export const SHELL: Record<Lang, Words> = {
  en: {
    home: { href: "/", label: "Third Strike, home" },
    navLabel: "Main",
    nav: [
      { href: "/check", label: "Check a group" },
      { href: "/for-districts", label: "For districts and councils" },
      { href: "/proof", label: "Proof" },
      { href: "/stack", label: "How it is built" },
    ],
    englishMark: "",
    menu: { open: "Menu", close: "Close" },
    skip: "Skip to content",
    explain: "Explain this page",
    theme: { light: "Light", dark: "Dark", system: "Device" },
    themeLabel: (name) => `Theme: ${name}. Change theme`,
    footer: {
      columns: [
        {
          title: "Use it",
          links: [
            { href: "/check", label: "Check a group" },
            { href: "/bring-your-list", label: "Check a list" },
            { href: "/map", label: "State by state" },
            { href: "/for-districts", label: "For districts and councils" },
            { href: "/org/sample", label: "Sample group" },
            { href: "/tour", label: "Two-minute tour" },
          ],
        },
        {
          title: "Understand it",
          links: [
            { href: "/learn", label: "Learn" },
            { href: "/learn#sign-in", label: "Sign-in guide" },
            { href: "/proof", label: "Proof" },
            { href: "/proof/method", label: "Method and limits" },
            { href: "/change-the-answer", label: "Try to change the answer" },
            { href: "/learn#glossary", label: "Glossary" },
            { href: "/learn#sources", label: "Sources" },
          ],
        },
        {
          title: "Build with it",
          links: [
            { href: "/developers", label: "Developers" },
            { href: "/developers#endpoints", label: "API reference" },
            { href: "/developers#mcp", label: "MCP" },
            { href: "/status", label: "Status" },
            { href: "/stack", label: "How it is built" },
          ],
        },
        {
          title: "About",
          links: [
            { href: "/about", label: "Why we built it" },
            { href: "/about#privacy", label: "Privacy" },
            { href: "/about#accessibility", label: "Accessibility" },
            { href: "/about#credits", label: "Credits" },
            { href: REPO, label: "GitHub", external: true },
          ],
        },
      ],
      notes: [
        "Made for the Amplify Your Ideas competition. Runs on the free AWS Amplify plan.",
        "Data: IRS Exempt Organizations files and U.S. Census, public domain.",
        "Third Strike explains public IRS rules. For advice about your own group, ask a tax professional or the IRS.",
      ],
      licence: "Code under the MIT licence. Typeface Epilogue, SIL Open Font Licence. Photographs from the Library of Congress and Wikimedia Commons, in the public domain",
      credits: "credits",
      top: "Back to top",
    },
  },
  // The Spanish header names the pages that exist in Spanish first. A page that exists only in English keeps its
  // link, with a Spanish label and the mark "(en inglés)"; in the footer the mark sits once on each column's heading.
  es: {
    home: { href: "/es", label: "Third Strike, inicio" },
    navLabel: "Principal",
    nav: [
      { href: "/es/org/sample", label: "Grupo de ejemplo" },
      { href: "/es#buscar", label: "Buscar un grupo" },
      { href: "/learn", label: "Aprender", english: true },
    ],
    englishMark: "(en inglés)",
    menu: { open: "Menú", close: "Cerrar" },
    skip: "Saltar al contenido",
    explain: "Explicar esta página",
    theme: { light: "Claro", dark: "Oscuro", system: "Dispositivo" },
    themeLabel: (name) => `Tema: ${name}. Cambiar tema`,
    footer: {
      columns: [
        {
          title: "En español",
          links: [
            { href: "/es", label: "Inicio" },
            { href: "/es#buscar", label: "Buscar un grupo" },
            { href: "/es/org/sample", label: "Grupo de ejemplo" },
            { href: "/es/map", label: "Estado por estado" },
          ],
        },
        {
          title: "Úselo",
          english: true,
          links: [
            { href: "/check", label: "Calcular una fecha" },
            { href: "/bring-your-list", label: "Revisar una lista" },
            { href: "/for-districts", label: "Para distritos y consejos" },
            { href: "/tour", label: "Recorrido de dos minutos" },
          ],
        },
        {
          title: "Entiéndalo",
          english: true,
          links: [
            { href: "/learn", label: "Aprender" },
            { href: "/learn#sign-in", label: "Guía para entrar al IRS" },
            { href: "/proof", label: "Pruebas" },
            { href: "/proof/method", label: "Método y límites" },
            { href: "/change-the-answer", label: "Intente cambiar la respuesta" },
            { href: "/learn#glossary", label: "Glosario" },
            { href: "/learn#sources", label: "Fuentes" },
          ],
        },
        {
          // Short enough to keep "(en inglés)" on the heading's own line, so the five lists start level.
          title: "Para programar",
          english: true,
          links: [
            { href: "/developers", label: "Desarrolladores" },
            { href: "/developers#endpoints", label: "Referencia de la API" },
            { href: "/developers#mcp", label: "MCP" },
            { href: "/status", label: "Estado del sitio" },
            { href: "/stack", label: "Cómo está hecho" },
          ],
        },
        {
          title: "Acerca de",
          english: true,
          links: [
            { href: "/about", label: "Por qué lo hicimos" },
            { href: "/about#privacy", label: "Privacidad" },
            { href: "/about#accessibility", label: "Accesibilidad" },
            { href: "/about#credits", label: "Créditos" },
            { href: REPO, label: "GitHub", external: true },
          ],
        },
      ],
      notes: [
        "Hecho para la competencia Amplify Your Ideas. Funciona con el plan gratuito de AWS Amplify.",
        "Datos: archivos de organizaciones exentas del IRS y datos del Censo de los Estados Unidos, de dominio público.",
        "Third Strike explica reglas públicas del IRS. Para recibir consejo sobre su propio grupo, consulte a un profesional de impuestos o al IRS.",
      ],
      licence: "Código con licencia MIT. Tipografía Epilogue, con licencia SIL Open Font. Fotografías de la Biblioteca del Congreso y de Wikimedia Commons, de dominio público",
      credits: "créditos, en inglés",
      top: "Volver arriba",
    },
  },
};
