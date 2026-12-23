import type { Metadata, Viewport } from "next";
import { Epilogue } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { ExplainToggle, ThemeToggle } from "@/components/shell/Toggles";
import { Reveal } from "@/components/shell/Reveal";
import { MobileMenu } from "@/components/shell/MobileMenu";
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

// Runs before paint so the saved theme never flashes. Light is the default.
const boot = `(function(){try{var t=localStorage.getItem("theme")||"light";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";document.documentElement.dataset.explain=sessionStorage.getItem("explain")==="on"?"on":"off";document.documentElement.classList.add("js")}catch(e){}})()`;

function Mark() {
  return (
    <span className="wordmark-mark" aria-hidden="true">
      <i style={{ background: "var(--card-white)", boxShadow: "inset 0 0 0 2px var(--ink)" }} />
      <i style={{ background: "var(--canary)" }} />
      <i style={{ background: "var(--pink)" }} />
    </span>
  );
}

const NAV = [
  { href: "/check", label: "Check a group" },
  { href: "/learn", label: "Learn" },
  { href: "/proof", label: "Proof" },
  { href: "/change-the-answer", label: "Try to change the answer" },
  { href: "/developers", label: "Developers" },
  { href: "/stack", label: "How it is built" },
];

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="light" data-explain="off" className={epilogue.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>
        <SkipLink />
        <header className="site-header">
          <div className="wrap bar">
            <Link href="/" className="wordmark" aria-label="Third Strike, home">
              <Mark />
              Third Strike
            </Link>
            <nav className="nav-links desk" aria-label="Main">
              {NAV.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}
              <ExplainToggle />
              <ThemeToggle />
            </nav>
            <MobileMenu nav={NAV} />
          </div>
        </header>
        <main id="main">{children}</main>
        <Reveal />
        <footer className="site-footer">
          <div className="wrap">
            <div className="footer-cols">
              <div>
                <h2>Use it</h2>
                <ul>
                  <li><Link href="/check">Check a group</Link></li>
                  <li><Link href="/bring-your-list">Check a list</Link></li>
                  <li><Link href="/for-districts">For school districts</Link></li>
                  <li><Link href="/org/sample">Sample group</Link></li>
                  <li><Link href="/tour">Two-minute tour</Link></li>
                </ul>
              </div>
              <div>
                <h2>Understand it</h2>
                <ul>
                  <li><Link href="/learn">Learn</Link></li>
                  <li><Link href="/learn#sign-in">Sign-in guide</Link></li>
                  <li><Link href="/proof">Proof</Link></li>
                  <li><Link href="/change-the-answer">Try to change the answer</Link></li>
                  <li><Link href="/learn#glossary">Glossary</Link></li>
                  <li><Link href="/learn#sources">Sources</Link></li>
                </ul>
              </div>
              <div>
                <h2>Build with it</h2>
                <ul>
                  <li><Link href="/developers">Developers</Link></li>
                  <li><Link href="/developers#endpoints">API reference</Link></li>
                  <li><Link href="/developers#mcp">MCP</Link></li>
                  <li><Link href="/status">Status</Link></li>
                  <li><Link href="/stack">How it is built</Link></li>
                </ul>
              </div>
              <div>
                <h2>About</h2>
                <ul>
                  <li><Link href="/about">Why we built it</Link></li>
                  <li><Link href="/about#privacy">Privacy</Link></li>
                  <li><Link href="/about#accessibility">Accessibility</Link></li>
                  <li><Link href="/about#credits">Credits</Link></li>
                  <li><a href={process.env.NEXT_PUBLIC_REPO_URL ?? "/about#source"}>GitHub</a></li>
                </ul>
              </div>
            </div>
            <div className="mt-12 grid gap-2 t-small muted measure">
              <p>Made for the Amplify Your Ideas hackathon. Runs on the free AWS Amplify plan.</p>
              <p>Data: IRS Exempt Organizations files and U.S. Census, public domain.</p>
              <p>Third Strike explains public IRS rules. For advice about your own group, ask a tax professional or the IRS.</p>
              <p>Code under the MIT licence. Typeface Epilogue, SIL Open Font Licence. Photographs from the Library of Congress and Wikimedia Commons, in the public domain (<a href="/about#credits">credits</a>). <a href="#main">Back to top</a></p>
            </div>
            <p className="footer-mark mt-16" aria-label="Third Strike">
              {"THIRD".split("").map((c, i) => (
                <span key={`a${i}`} className={["", "c", "p", "", "c"][i]} aria-hidden="true">{c}</span>
              ))}
              <span className="gap" aria-hidden="true" />
              {"STRIKE".split("").map((c, i) => (
                <span key={`b${i}`} className={["p", "", "c", "p", "", "s"][i]} aria-hidden="true">{c}</span>
              ))}
            </p>
          </div>
        </footer>
        <WebVitals />
      </body>
    </html>
  );
}
