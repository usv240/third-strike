"use client";

import { useEffect } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { announcePrefs, useBrowser } from "@/lib/use-browser";

type Theme = "light" | "dark" | "system";
const NEXT: Record<Theme, Theme> = { light: "dark", dark: "system", system: "light" };
const LABEL: Record<Theme, string> = { light: "Light", dark: "Dark", system: "Device" };

function apply(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function ThemeToggle() {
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
        aria-label={`Theme: ${LABEL[theme]}. Change theme`}
      >
        {LABEL[theme]}
      </button>
      <InfoButton id="theme.toggle" />
    </span>
  );
}

export function ExplainToggle() {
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
        Explain this page
      </button>
      <InfoButton id="explain.toggle" />
    </span>
  );
}
