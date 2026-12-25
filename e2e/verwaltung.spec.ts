import { expect, test } from "@playwright/test";
import { ADMIN, JOIN_CODE, adminPage, login, register, setSwitch } from "./helpers";

test("Rund um die Uhr offen: Raster beginnt um 00:00, Buchen und Stornieren", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto("/admin/bookings/settings");
  const hours = page.locator("input[name=openingHoursJson]");
  const before = JSON.parse(await hours.inputValue()) as Record<string, [string, string][]>;
  const always = "Rund um die Uhr offen (24/7)";
  const save = async () => {
    await page.getByRole("button", { name: "Einstellungen speichern" }).click();
    await expect(page.getByText(/gespeichert/i).first()).toBeVisible();
  };
  await setSwitch(page, always, true);
  await save();
  try {
    await page.goto("/bookings");
    await page.getByRole("button", { name: /^Indoor Bahn 2/ }).click();
    await page.getByRole("button", { name: "Übermorgen", exact: true }).click();
    const slots = page.getByRole("button", { name: /^\d\d:\d\d Uhr/ });
    await expect(slots.first()).toHaveAccessibleName(/^00:00 Uhr/);
    await expect(slots).toHaveCount(48);

    // Eine freie Zeit innerhalb der bewilligten Schiesszeiten buchen, falls es am Tag eine gibt.
    const free = page.locator("button:enabled").filter({ hasText: /^\d\d:\d\d/ });
    for (let day = 0; day < 7 && (await free.count()) === 0; day++) {
      await page.getByRole("button", { name: /nächster Tag/i }).click();
      await page.waitForTimeout(700);
    }
    await free.first().click();
    await page.getByRole("button", { name: /Verbindlich buchen|Anfrage senden/ }).click();
    await expect(page).toHaveURL(/\/bookings\/c/);
    await expect(page.locator("main")).toContainText("Indoor Bahn 2");
    await page.getByRole("button", { name: /stornieren/i }).first().click();
    const confirm = page.getByRole("dialog").getByRole("button", { name: /stornieren/i });
    if (await confirm.isVisible({ timeout: 1500 }).catch(() => false)) await confirm.click();
    await expect(page.locator("main")).toContainText("Storniert");
  } finally {
    await page.goto("/admin/bookings/settings");
    if (!Object.values(before).every((r) => r[0]?.[1] === "24:00")) {
      await setSwitch(page, always, false);
      for (const [d, name] of [["1", "Montag"], ["2", "Dienstag"], ["3", "Mittwoch"], ["4", "Donnerstag"], ["5", "Freitag"], ["6", "Samstag"], ["0", "Sonntag"]] as const) {
        const r = before[d]?.[0];
        const full = r?.[0] === "00:00" && r[1] === "24:00";
        await page.getByRole("combobox", { name: `${name}: Öffnung` }).selectOption(full ? "full" : r ? "open" : "closed");
        if (r && !full) {
          await page.getByLabel(`${name} von`).fill(r[0]);
          await page.getByLabel(`${name} bis`).fill(r[1] === "24:00" ? "00:00" : r[1]);
        }
      }
      expect(JSON.parse(await hours.inputValue())).toEqual(before);
    }
    await save();
  }
});

test("Claude ist ohne Schlüssel nicht aktiv", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto("/admin/ai");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("main")).toContainText(/Schlüssel|API-Key/i);
  await expect(page.locator("body")).not.toContainText("sk-ant-api");
});

test("Beitragsrechnung in Raten: Rest bleibt offen, dann bezahlt", async ({ page, browser }) => {
  const name = `Raten Test ${Date.now()}`;
  await register(page, name, JOIN_CODE);
  const admin = await adminPage(browser);
  await admin.goto("/admin/billing/members");
  const row = admin.locator("main div").filter({ has: admin.getByText(name, { exact: true }) }).filter({ has: admin.getByRole("combobox", { name: "Beitragskategorie" }) }).last();
  await row.getByRole("combobox").selectOption({ index: 1 });
  await row.getByTitle(/abweichend|individuell/i).fill("150");
  await row.getByRole("button", { name: "Speichern" }).click();
  await row.getByRole("button", { name: /Rechnung \d{4}/ }).click();
  await expect(row.getByRole("link", { name: /Offen/ })).toBeVisible();
  const id = (await row.getByRole("link", { name: /Offen/ }).getAttribute("href"))!.split("/")[3]!;

  await admin.goto(`/admin/billing/invoices/${id}`);
  await admin.getByLabel("Betrag").fill("200");
  await admin.getByRole("button", { name: "Erfassen" }).click();
  await expect(admin.getByText(/zwischen 0.01 und/).first()).toBeVisible();
  await admin.getByLabel("Betrag").fill("60");
  await admin.getByRole("button", { name: "Erfassen" }).click();
  await expect(admin.getByText(/60\.00 von .*150\.00 bezahlt/).first()).toBeVisible();

  await page.goto("/billing");
  await expect(page.locator("main")).toContainText(/90\.00/);
  await expect(page.locator("main")).toContainText(/60\.00 von .*150\.00 bezahlt/);

  await admin.getByLabel("Betrag").fill("90");
  await admin.getByRole("button", { name: "Erfassen" }).click();
  await expect(admin.getByText("Bezahlt", { exact: true }).first()).toBeVisible();
  await admin.context().close();
});
