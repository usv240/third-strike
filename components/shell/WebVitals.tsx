"use client";

import { useReportWebVitals } from "next/web-vitals";

// Real visitors' Core Web Vitals, sent once each as the page settles. Only the kind of page goes with them
// ("org", "home", "proof"), never the URL, so a group a visitor looked at is not recorded.
function pageKind(path: string): string {
  const p = path.replace(/^\/es(?=\/)/, "");
  const first = p.split("/")[1] ?? "";
  return (path.startsWith("/es/") ? "es-" : "") + (first || "home");
}

const report = (m: { name: string; value: number; rating: string }) => {
  // Our browser tests drive Chrome by script; only people's visits are counted.
  if (navigator.webdriver) return;
  if (!["TTFB", "FCP", "LCP", "CLS", "INP"].includes(m.name)) return;
  const body = JSON.stringify({
    name: m.name,
    value: Math.round(m.name === "CLS" ? m.value * 1000 : m.value),
    rating: m.rating,
    page: pageKind(location.pathname).slice(0, 40),
    device: matchMedia("(max-width: 767px)").matches ? "phone" : "desktop",
  });
  if (!navigator.sendBeacon?.("/api/app/vitals", new Blob([body], { type: "application/json" }))) {
    void fetch("/api/app/vitals", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
  }
};

export function WebVitals() {
  useReportWebVitals(report);
  return null;
}
