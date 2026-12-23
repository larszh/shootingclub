import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

/** E2E-Tests gegen eine laufende, gebaute App mit Demo-Daten (siehe docs/TESTING.md). */
const localChromium = "/opt/pw-browsers/chromium";

export default defineConfig({
  testDir: "./e2e",
  // Die Tests teilen sich den Demo-Verein und stellen Einstellungen um: nacheinander.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    locale: "de-CH",
    timezoneId: "Europe/Zurich",
    trace: "on-first-retry",
    serviceWorkers: "block",
    launchOptions: existsSync(localChromium) ? { executablePath: localChromium } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], locale: "de-CH" } },
    { name: "handy", use: { ...devices["Pixel 7"], locale: "de-CH" }, grep: /@handy/ },
  ],
});
