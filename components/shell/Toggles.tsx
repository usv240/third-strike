"use client";

import { useEffect } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { INFO, type InfoId } from "@/content/info";
import { announcePrefs, useBrowser } from "@/lib/use-browser";
import { SHELL, type Lang } from "./lang";

type Theme = "light" | "dark" | "system";
const NEXT: Record<Theme, Theme> = { light: "dark", dark: "system", system: "light" };

/**
 * The "i" beside a header control. A Spanish page shows the Spanish explanation, the entry named "es." plus the same
 * id in content/info.ts, as soon as that entry is written, so Spanish words never open an English explanation.
 */
function ToggleInfo({ id, lang }: { id: "theme.toggle" | "explain.toggle"; lang: Lang }) {
  if (lang === "en") return <InfoButton id={id} />;
  const twin = `es.${id}`;
  return twin in INFO ? <InfoButton id={twin as InfoId} /> : null;
}

function apply(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function ThemeToggle({ lang = "en" }: { lang?: Lang }) {
  const w = SHELL[lang];
  const theme = useBrowser(() => ((localStorage.getItem("theme") as Theme | null) ?? "light"), "light" as Theme);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => { if ((localStorage.getItem("theme") ?? "light") === "system") apply("system"); };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return (
    <span className="inline-flex items-center">
      <button
        type="button"
        className="toggle"
        onClick={() => { const t = NEXT[theme]; localStorage.setItem("theme", t); apply(t); announcePrefs(); }}
        aria-label={w.themeLabel(w.theme[theme])}
      >
        {w.theme[theme]}
      </button>
      <ToggleInfo id="theme.toggle" lang={lang} />
    </span>
  );
}

export function ExplainToggle({ lang = "en" }: { lang?: Lang }) {
  const on = useBrowser(() => document.documentElement.dataset.explain === "on", false);
  return (
    <span className="inline-flex items-center">
      <button
        type="button"
        className="toggle"
        aria-pressed={on}
        onClick={() => {
          const next = !on;
          document.documentElement.dataset.explain = next ? "on" : "off";
          sessionStorage.setItem("explain", next ? "on" : "off");
          announcePrefs();
        }}
      >
        {SHELL[lang].explain}
      </button>
      <ToggleInfo id="explain.toggle" lang={lang} />
    </span>
  );
}
