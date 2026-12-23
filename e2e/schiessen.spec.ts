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
