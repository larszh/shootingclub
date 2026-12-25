import { expect, test } from "@playwright/test";
import { JOIN_CODE, register } from "./helpers";

test("Durchgang starten, Schüsse erfassen, abschliessen @handy", async ({ page }) => {
  await register(page, "Karl Kimme", JOIN_CODE);
  await page.goto("/scores/matches/new");
  await page.getByRole("button", { name: /^Freies Training – 10 Schuss/ }).click();
  await page.getByRole("button", { name: "Los geht's" }).click();
  await expect(page).toHaveURL(/\/scores\/matches\/c/);

  for (let i = 0; i < 10; i++) await page.getByRole("button", { name: "9", exact: true }).click();
  await expect(page.locator("main")).toContainText("90");
  await page.getByRole("button", { name: /abschliessen/i }).first().click();
  const confirm = page.getByRole("dialog").getByRole("button", { name: /abschliessen/i });
  if (await confirm.isVisible({ timeout: 1500 }).catch(() => false)) await confirm.click();
  await expect(page.locator("main")).toContainText(/Abgeschlossen|wieder öffnen/i);

  // Nach dem Neuladen steht das Resultat auf dem Server.
  await page.reload();
  await expect(page.locator("main")).toContainText("90");
  await page.goto("/scores/matches");
  await expect(page.locator("main")).toContainText("Freies Training");
});

test("Durchgang löschen und aus dem Papierkorb zurückholen", async ({ page }) => {
  await register(page, "Paula Papierkorb", JOIN_CODE);
  await page.goto("/scores/matches/new");
  await page.getByRole("button", { name: /^Freies Training – 10 Schuss/ }).click();
  await page.getByRole("button", { name: "Los geht's" }).click();
  await expect(page).toHaveURL(/\/scores\/matches\/c/);
  const url = page.url();
  for (let i = 0; i < 10; i++) await page.getByRole("button", { name: "8", exact: true }).click();
  await expect(page.locator("main")).toContainText("80");
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.locator("main")).toContainText("80");

  await page.getByRole("button", { name: /löschen/i }).last().click();
  await expect(page.getByRole("dialog")).toContainText("30 Tage lang zurückholen");
  await page.getByRole("dialog").getByRole("button", { name: "Löschen", exact: true }).click();
  await expect(page).toHaveURL(/\/scores$/);
  await page.goto("/scores/matches");
  await page.getByRole("link", { name: "Papierkorb (1)" }).click();
  await expect(page.locator("main")).toContainText("noch 30 Tage");
  await page.getByRole("button", { name: /^Zurückholen/ }).click();
  await expect(page).toHaveURL(url);
  await expect(page.locator("main")).toContainText("80");
  await page.goto("/scores/trash");
  await expect(page.locator("main")).toContainText("Der Papierkorb ist leer");
});
