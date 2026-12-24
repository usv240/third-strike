import type { MetadataRoute } from "next";

// Served at /manifest.webmanifest; Next.js adds the <link rel="manifest"> tag to every page on its own.
// The colours are the light theme's --paper in app/globals.css, the same white the layout sets as its theme colour,
// so an installed window opens on the page's own ground. The icons are the ones the site already serves.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Third Strike",
    short_name: "Third Strike",
    description:
      "Shows a PTA, booster club or youth league the day to file its yearly IRS form by, with the steps, so it keeps its tax-exempt status.",
    id: "/",
    start_url: "/",
    scope: "/",
    lang: "en",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
      { src: "/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
    ],
  };
}
