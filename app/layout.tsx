import type { Metadata, Viewport } from "next";
import { Epilogue } from "next/font/google";
import "./globals.css";
import { Reveal } from "@/components/shell/Reveal";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SkipLink } from "@/components/shell/SkipLink";
import { WebVitals } from "@/components/shell/WebVitals";

const epilogue = Epilogue({ subsets: ["latin"], weight: ["400", "500", "900"], variable: "--font-epilogue", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Third Strike: keep your group's tax-exempt status", template: "%s | Third Strike" },
  description:
    "Shows a PTA, booster club or youth league the day to file its yearly IRS form by, with the steps, so it keeps its tax-exempt status.",
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  openGraph: {
    siteName: "Third Strike",
    type: "website",
    title: "Third Strike: beat the date",
    description: "The day a PTA, booster club or youth league files its yearly IRS form by, and the ten-minute steps.",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1026" },
  ],
};

// Runs before paint so the saved theme never flashes. Light is the default. A page under /es is marked as Spanish here,
// so a screen reader starts in the right voice; Reveal keeps the mark right when the visitor moves between languages.
const boot = `(function(){try{var t=localStorage.getItem("theme")||"light";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";document.documentElement.dataset.explain=sessionStorage.getItem("explain")==="on"?"on":"off";document.documentElement.classList.add("js");if(/^\\/es(\\/|$)/.test(location.pathname))document.documentElement.lang="es"}catch(e){}})()`;


export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="light" data-explain="off" className={epilogue.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>
        <SkipLink />
        <SiteHeader />
        <main id="main">{children}</main>
        <Reveal />
        <SiteFooter />
        <WebVitals />
      </body>
    </html>
  );
}
