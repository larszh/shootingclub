import { expect, type Browser, type Page } from "@playwright/test";

export const JOIN_CODE = "DEMO42";
export const ADMIN = { email: "anna@example.ch", password: "demo1234" };
export const MEMBER = { email: "beat@example.ch", password: "demo1234" };
export const SUPER_ADMIN = { email: "admin@example.ch", password: "admin1234" };

export async function login(page: Page, user: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("E-Mail").fill(user.email);
  await page.locator("input[name=password]").fill(user.password);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Eigenes Konto für den Test, damit nichts vom Zustand der Demo-Personen abhängt. */
export async function register(page: Page, name: string, joinCode?: string) {
  const user = { name, email: `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.ch`, password: "e2e-passwort-1" };
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("E-Mail").fill(user.email);
  await page.locator("input[name=password]").fill(user.password);
  if (joinCode) await page.locator("input[name=joinCode]").fill(joinCode);
  await page.getByRole("button", { name: "Konto erstellen" }).click();
  await expect(page).not.toHaveURL(/\/register/);
  return user;
}

/** Zweite, unabhängige Sitzung (z.B. Verwaltung neben dem Mitglied). */
export async function adminPage(browser: Browser) {
  const ctx = await browser.newContext({ locale: "de-CH", timezoneId: "Europe/Zurich", serviceWorkers: "block" });
  const page = await ctx.newPage();
  await login(page, ADMIN);
  return page;
}

/** Stellt einen Schalter auf den gewünschten Zustand und wartet, bis er dort steht. */
export async function setSwitch(page: Page, name: string | RegExp, on: boolean) {
  const sw = page.getByRole("switch", { name });
  if ((await sw.isChecked()) !== on) await sw.click();
  await expect(sw).toBeChecked({ checked: on });
}
