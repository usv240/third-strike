import { defineConfig, devices } from "@playwright/test";

// Browser tests against a running site. BASE_URL defaults to the local dev server.
// Run: npx playwright test            (or BASE_URL=https://third-strike.amplify.app npx playwright test)
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  retries: 1,
  use: { baseURL: process.env.BASE_URL ?? "http://localhost:3000", channel: "chrome", userAgent: "third-strike-e2e/1.0 Chrome" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "phone", use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
});
