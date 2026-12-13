"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Marks [data-reveal] blocks as shown when they enter the viewport, once. Content is visible without script. */
export function Reveal() {
  const path = usePathname();
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>("[data-reveal]:not([data-shown])")];
    if (!("IntersectionObserver" in window)) { els.forEach((e) => (e.dataset.shown = "")); return; }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((en) => { if (en.isIntersecting) { (en.target as HTMLElement).dataset.shown = ""; io.unobserve(en.target); } }),
      { rootMargin: "0px 0px -12% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [path]);
  return null;
}
