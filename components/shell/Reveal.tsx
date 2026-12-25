"use client";

import { useEffect, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { langOf } from "./lang";

/** Marks [data-reveal] blocks as shown when they enter the viewport, once. Content is visible without script, in print and in a full-page capture. */
export function Reveal() {
  const path = usePathname();
  // A not-found render can write the <html> attributes afresh. Put the saved theme, the explain
  // setting and the script marker back before paint, on every page.
  useLayoutEffect(() => {
    document.documentElement.lang = langOf(path);
    try {
      const root = document.documentElement;
      const t = localStorage.getItem("theme") || "light";
      const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
      if (root.dataset.theme !== (dark ? "dark" : "light")) root.dataset.theme = dark ? "dark" : "light";
      const explain = sessionStorage.getItem("explain") === "on" ? "on" : "off";
      if (root.dataset.explain !== explain) root.dataset.explain = explain;
      root.classList.add("js");
    } catch { /* storage is off: the defaults stand */ }
  }, [path]);
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>("[data-reveal]:not([data-shown])")];
    if (!("IntersectionObserver" in window)) { els.forEach((e) => (e.dataset.shown = "")); return; }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((en) => { if (en.isIntersecting) { (en.target as HTMLElement).dataset.shown = ""; io.unobserve(en.target); } }),
      { rootMargin: "0px 0px -12% 0px" },
    );
    els.forEach((e) => io.observe(e));
    // Blocks near the foot of the page can sit below the trigger line even at full scroll: show them there.
    const atEnd = () => {
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        document.querySelectorAll<HTMLElement>("[data-reveal]:not([data-shown])").forEach((e) => (e.dataset.shown = ""));
      }
    };
    window.addEventListener("scroll", atEnd, { passive: true });
    // A full-page capture, a print or a reader who has not scrolled yet still gets every block: after a
    // moment, or when the window grows to the whole page, the rest are shown at once with no travel.
    const showAll = () => {
      document.querySelectorAll<HTMLElement>("[data-reveal]:not([data-shown])").forEach((e) => { e.dataset.instant = ""; e.dataset.shown = ""; });
    };
    const startHeight = window.innerHeight;
    const grown = () => { if (window.innerHeight > startHeight * 1.5) showAll(); };
    const timer = window.setTimeout(showAll, 1500);
    window.addEventListener("beforeprint", showAll);
    window.addEventListener("resize", grown);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener("scroll", atEnd);
      window.removeEventListener("beforeprint", showAll);
      window.removeEventListener("resize", grown);
    };
  }, [path]);
  return null;
}
