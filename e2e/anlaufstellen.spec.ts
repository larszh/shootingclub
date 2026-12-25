import { expect, test } from "@playwright/test";
import { adminPage, login, register, JOIN_CODE, SUPER_ADMIN } from "./helpers";

test("Mitglied ohne E-Mail erfassen, Doppelte erkennen und für die Person zusagen", async ({ browser }) => {
  const page = await adminPage(browser);
  const name = `Ohne Mail ${Date.now()}`;
  await page.goto("/admin/members/new");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Ort").fill("Thun");
  await page.getByRole("button", { name: "Mitglied speichern" }).click();
  await expect(page.getByText(`${name} ist erfasst.`)).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("");

  // Gleicher Name nochmals: nachfragen statt doppelt anlegen
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Mitglied speichern" }).click();
  await expect(page.getByText(`${name} gibt es schon im Verein`)).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name);
  await page.getByRole("link", { name: `${name} öffnen` }).click();
  await expect(page.getByLabel("Ort")).toHaveValue("Thun");
  await expect(page.locator("body")).not.toContainText("standchef.invalid");

  // Jemand hat angerufen: Der Verein sagt für die Person zu
  await page.goto("/events");
  await page.locator("main").getByRole("link", { name: /Training 300 m/ }).first().click();
  await page.getByRole("button", { name: "Für jemanden antworten" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("searchbox").fill(name);
  await dialog.getByRole("button", { name }).click();
  await dialog.getByRole("button", { name: "Kommt", exact: true }).click();
  await expect(page.getByText(new RegExp(`${name} (ist angemeldet|steht jetzt auf der Warteliste)`)).first()).toBeVisible();
  await dialog.getByRole("searchbox").fill(name);
  await dialog.getByRole("button", { name }).click();
  await dialog.getByRole("button", { name: "Antwort löschen" }).click();
  await expect(page.getByText(`Die Antwort von ${name} ist gelöscht.`).first()).toBeVisible();
  await page.context().close();
});

test("Problem melden, Betreiber antwortet @handy", async ({ page, browser }) => {
  await register(page, "Melde Test", JOIN_CODE);
  const text = `Der Knopf blieb grau ${Date.now()}`;
  await page.goto("/help");
  await page.getByRole("link", { name: /Problem melden/ }).click();
  await page.getByRole("button", { name: "Abschicken" }).click();
  await expect(page.getByText("Bitte ein paar Worte schreiben.").first()).toBeVisible();
  await page.getByLabel(/Was hast du gemacht/).fill(text);
  await page.getByRole("button", { name: "Abschicken" }).click();
  await expect(page.getByText(/deine Meldung ist angekommen/)).toBeVisible();
  // Mitglieder kommen nicht in den Posteingang des Betreibers
  await page.goto("/super/feedback");
  await expect(page.locator("body")).not.toContainText(text);

  const ctx = await browser.newContext({ locale: "de-CH", timezoneId: "Europe/Zurich", serviceWorkers: "block" });
  const operator = await ctx.newPage();
  await login(operator, SUPER_ADMIN);
  await operator.goto("/super/feedback?show=500");
  const card = operator.locator("main div").filter({ hasText: text }).filter({ has: operator.getByText("Antworten", { exact: true }) }).last();
  await card.getByText("Antworten", { exact: true }).click();
  await card.getByRole("textbox").fill("Ist behoben, danke!");
  await card.getByRole("button", { name: "Antwort schicken" }).click();
  await expect(operator.getByText(text)).toHaveCount(0);
  await ctx.close();

  await page.goto("/help/feedback");
  await expect(page.getByText("Ist behoben, danke!")).toBeVisible();
});
