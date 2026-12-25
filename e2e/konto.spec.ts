import { expect, test } from "@playwright/test";
import { adminPage, JOIN_CODE, login, MEMBER, register, setSwitch } from "./helpers";

test("Anmelden mit falschem und richtigem Passwort", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-Mail").fill(MEMBER.email);
  await page.locator("input[name=password]").fill("falsch-falsch");
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
  await login(page, MEMBER);
  await page.goto("/me");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Beat Beispiel");
});

test("Ohne Anmeldung kein Zugang, Mitglied kommt nicht in die Verwaltung", async ({ page }) => {
  await page.goto("/admin/members");
  await expect(page).toHaveURL(/\/login/);
  await login(page, MEMBER);
  for (const path of ["/admin", "/admin/members", "/admin/billing", "/super"]) {
    // Die Umleitung wird teils gestreamt (Status 200): in der Antwort dürfen trotzdem keine Daten stehen.
    expect(await (await page.request.get(path)).text(), path).not.toContain("anna@example.ch");
    await page.goto(path);
    await expect(async () => {
      const here = new URL(page.url()).pathname;
      const notFound = await page.getByText("Seite nicht gefunden").count();
      expect(!here.startsWith(path) || notFound > 0, path).toBe(true);
    }).toPass();
  }
});

test("Registrieren mit Beitrittscode @handy", async ({ page }) => {
  await register(page, "Erika Test", JOIN_CODE);
  await page.goto("/scores");
  await expect(page.getByRole("heading", { level: 1, name: "Schiessen" })).toBeVisible();
});

test("Beitritt mit Freigabe: warten, freigeben, Zugang", async ({ page, browser }) => {
  const admin = await adminPage(browser);
  await admin.goto("/admin/members/requests");
  await setSwitch(admin, "Beitritt mit Freigabe", true);
  // Der Zustand muss auf dem Server angekommen sein, bevor sich jemand registriert.
  await expect(async () => {
    await admin.reload();
    await expect(admin.getByRole("switch", { name: "Beitritt mit Freigabe" })).toBeChecked({ timeout: 1000 });
  }).toPass();
  try {
    const name = `Wartend ${Date.now()}`;
    await register(page, name, JOIN_CODE);
    await page.goto("/scores");
    await expect(page.getByRole("heading", { level: 1, name: "Schiessen" })).toHaveCount(0);

    await admin.reload();
    const row = admin.locator("li, article, div").filter({ hasText: name }).filter({ has: admin.getByRole("button", { name: "Freigeben" }) }).last();
    await row.getByRole("button", { name: "Freigeben" }).click();
    const confirm = admin.getByRole("dialog").getByRole("button", { name: /Freigeben/ });
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    await expect(row).toHaveCount(0);

    await expect(async () => {
      await page.goto("/scores");
      await expect(page.getByRole("heading", { level: 1, name: "Schiessen" })).toBeVisible({ timeout: 2000 });
    }).toPass();
  } finally {
    await admin.goto("/admin/members/requests");
    await setSwitch(admin, "Beitritt mit Freigabe", false);
    await expect(async () => {
      await admin.reload();
      await expect(admin.getByRole("switch", { name: "Beitritt mit Freigabe" })).not.toBeChecked({ timeout: 1000 });
    }).toPass();
  }
});

test("Sprache wechseln auf den Anmeldeseiten", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("lang", /^de/);
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", /^en/);
  await page.getByRole("button", { name: "Français" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", /^fr/);
  await page.getByRole("button", { name: "Deutsch" }).click();
  await expect(page.getByRole("button", { name: "Anmelden", exact: true })).toBeVisible();
});

test("Einstellungen: Modul ausschalten und wieder ein, Profil über «Mehr»", async ({ browser }) => {
  const page = await adminPage(browser);
  await page.goto("/admin");
  await page.getByRole("main").getByRole("link", { name: /^Module/ }).click();
  await expect(page).toHaveURL(/\/admin\/modules$/);
  await setSwitch(page, /Kurse/, false);
  try {
    await page.goto("/me");
    await expect(page.getByRole("main").getByRole("link", { name: "Kurse" })).toHaveCount(0);
  } finally {
    await page.goto("/admin/modules");
    await setSwitch(page, /Kurse/, true);
  }
  await page.goto("/me");
  await expect(page.getByRole("main").getByRole("link", { name: "Kurse" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: /Profil und Darstellung/ }).first().click();
  await expect(page).toHaveURL(/\/me\/profile$/);
  await expect(page.getByLabel("Anzeigename")).toBeVisible();
  await page.context().close();
});
