"use client";

import { useEffect, useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";

type Theme = "light" | "dark" | "system";
const NEXT: Record<Theme, Theme> = { light: "dark", dark: "system", system: "light" };
const LABEL: Record<Theme, string> = { light: "Light", dark: "Dark", system: "Device" };

function apply(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => {
    const saved = (localStorage.getItem("theme") as Theme | null) ?? "light";
    setTheme(saved);
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => { if ((localStorage.getItem("theme") ?? "light") === "system") apply("system"); };
    mq.addEventListener("change", onChange);
    const sync = () => setTheme((localStorage.getItem("theme") as Theme | null) ?? "light");
    window.addEventListener("ts:prefs", sync);
    return () => { mq.removeEventListener("change", onChange); window.removeEventListener("ts:prefs", sync); };
  }, []);
  return (
    <span className="inline-flex items-center">
      <button
        type="button"
        className="toggle"
        onClick={() => { const t = NEXT[theme]; setTheme(t); localStorage.setItem("theme", t); apply(t); window.dispatchEvent(new Event("ts:prefs")); }}
        aria-label={`Theme: ${LABEL[theme]}. Change theme`}
      >
        {LABEL[theme]}
      </button>
      <InfoButton id="theme.toggle" />
    </span>
  );
}

export function ExplainToggle() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(document.documentElement.dataset.explain === "on");
    sync();
    window.addEventListener("ts:prefs", sync);
    return () => window.removeEventListener("ts:prefs", sync);
  }, []);
  return (
    <span className="inline-flex items-center">
      <button
        type="button"
        className="toggle"
        aria-pressed={on}
        onClick={() => {
          const next = !on;
          setOn(next);
          document.documentElement.dataset.explain = next ? "on" : "off";
          sessionStorage.setItem("explain", next ? "on" : "off");
          window.dispatchEvent(new Event("ts:prefs"));
        }}
      >
        Explain this page
      </button>
      <InfoButton id="explain.toggle" />
    </span>
  );
}
