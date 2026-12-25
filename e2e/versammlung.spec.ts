import { expect, test } from "@playwright/test";
import { adminPage, login, MEMBER } from "./helpers";

test("GV @handy: Traktanden freigeben, Präsenz, Abstimmung, Protokoll sperren", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const admin = await adminPage(browser);
  const title = `GV ${Date.now()}`;
  const day = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  await admin.goto("/admin/events/new");
  await admin.locator("input[name=title]").fill(title);
  await admin.getByRole("button", { name: "Versammlung", exact: true }).click();
  await admin.locator("input[name=date]").fill(day);
  await admin.locator("main form button[type=submit]").first().click();
  await expect(admin).toHaveURL(/\/events\/[a-z0-9]{20,}(\?|$)/);
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText(title);
  const url = new URL(admin.url()).pathname;

  await admin.getByRole("button", { name: "Mit üblichen GV-Traktanden" }).click();
  await expect(admin).toHaveURL(/\/assembly\/manage/);
  await expect(admin.getByText("Jahresrechnung und Revisionsbericht")).toBeVisible();

  // Vor der Freigabe sehen Mitglieder nichts
  await login(page, MEMBER);
  expect((await page.goto(`${url}/assembly`))!.status()).toBe(404);
  await admin.getByRole("switch", { name: "Mitglieder benachrichtigen" }).click();
  await admin.getByRole("button", { name: "Traktanden freigeben" }).click();
  await expect(admin.getByText(/Freigegeben am/)).toBeVisible();
  await page.goto(url);
  await page.getByRole("link", { name: /Traktanden/ }).click();
  await expect(page.locator("main")).toContainText("Entlastung des Vorstands");
  // Mitglieder kommen weder in die Verwaltung noch an die Präsenzliste
  await page.goto(`${url}/assembly/manage?tab=people`);
  await expect(page).toHaveURL(/\/assembly$/);
  expect((await page.goto(`${url}/assembly/print?doc=list`))!.status()).toBe(404);

  await admin.goto(`${url}/assembly/manage?tab=people`);
  for (const name of ["Anna Muster", "Beat Beispiel"]) {
    await admin.getByRole("searchbox").fill(name);
    const here = admin.locator(`[data-person="${name}"]`).getByRole("button", { name: "Da", exact: true });
    await here.click();
    await expect(here).toHaveAttribute("aria-pressed", "true");
  }
  await expect(admin.locator("main")).toContainText(/2\s*anwesend/);

  await admin.getByRole("link", { name: "Protokoll", exact: true }).click();
  const item = admin.locator('[data-item="6"]');
  await item.getByLabel("Protokoll zu diesem Traktandum").fill("Die Rechnung schliesst mit einem Gewinn.");
  await item.getByLabel("Ja", { exact: true }).fill("3");
  await expect(item.getByText(/nur 2 Stimmberechtigte/).first()).toBeVisible();
  // Unmögliche Zahl: nichts gespeichert, also auch keine Freigabe (danach wäre der Text gesperrt und weg)
  await admin.getByRole("button", { name: "Protokoll freigeben" }).click();
  await expect(admin.getByText(/noch nicht gespeichert\. Bitte zuerst/)).toBeVisible();
  await expect(item.getByLabel("Protokoll zu diesem Traktandum")).toHaveValue("Die Rechnung schliesst mit einem Gewinn.");
  await item.getByRole("button", { name: "Einstimmig (2 Ja)" }).click();
  await expect(item.getByRole("status")).toHaveText("Gespeichert");
  await expect(item.getByRole("button", { name: "Angenommen" })).toHaveAttribute("aria-pressed", "true");
  await admin.reload();
  await expect(item.getByLabel("Protokoll zu diesem Traktandum")).toHaveValue("Die Rechnung schliesst mit einem Gewinn.");

  await admin.getByRole("switch", { name: "Mitglieder benachrichtigen" }).click();
  await admin.getByRole("button", { name: "Protokoll freigeben" }).click();
  await expect(admin.getByText(/gesperrt/).first()).toBeVisible();
  await page.goto(`${url}/assembly`);
  await expect(page.locator("main")).toContainText("Die Rechnung schliesst mit einem Gewinn.");
  await expect(page.locator("main")).toContainText("2 Ja, 0 Nein, 0 Enthaltungen");
  await expect(page.locator("main")).not.toContainText("Beat Beispiel");
  await page.goto(`${url}/assembly/print?doc=minutes`);
  await expect(page.locator("body")).toContainText("Angenommen");
  await expect(page.locator("body")).not.toContainText("Beat Beispiel");
  await admin.context().close();
});
