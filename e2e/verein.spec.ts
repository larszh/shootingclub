import { expect, test, type Page } from "@playwright/test";
import { ADMIN, MEMBER, login, setSwitch } from "./helpers";

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const confirm = (page: Page, name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true }).click();

test("Anlass ohne Konto @handy: anmelden, ändern, abmelden, ausgebucht", async ({ page, browser }) => {
  const title = `E2E Schnuppertag ${Date.now()}`;
  await login(page, ADMIN);
  await page.goto("/admin/events/new");
  await page.locator("input[name=title]").fill(title);
  await page.locator("input[name=date]").fill(inDays(20));
  await page.locator("input[name=capacity]").fill("3");
  await page.getByRole("checkbox", { name: /Auch ohne Konto anmelden/ }).check();
  await page.locator("main form button[type=submit]").first().click();
  await expect(page).toHaveURL(/\/events\/[a-z0-9]{20,}(\?|$)/);
  const eventUrl = page.url();
  const link = (await page.locator("main a[href*='/e/']").first().getAttribute("href"))!;

  const guest = await (await browser.newContext({ locale: "de-CH", serviceWorkers: "block" })).newPage();
  await guest.goto(link);
  await expect(guest.getByRole("heading", { name: title })).toBeVisible();
  await guest.getByLabel("Vorname und Name").fill("Rita Gast");
  await guest.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(guest.getByText("Bitte eine gültige E-Mail-Adresse angeben.").first()).toBeVisible();
  await expect(guest.getByLabel("Vorname und Name")).toHaveValue("Rita Gast");
  const mail = `e2e-${Date.now()}@example.ch`;
  await guest.getByLabel("E-Mail").fill(mail);
  await guest.getByLabel("Anzahl Personen").selectOption("2");
  await guest.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(guest.getByText("Du bist angemeldet, Rita Gast")).toBeVisible();
  const own = guest.url();

  // Dieselbe Adresse nochmals: keine zweite Anmeldung, kein Hinweis auf fremde Angaben
  await guest.goto(link);
  await guest.getByLabel("Vorname und Name").fill("Jemand Anders");
  await guest.getByLabel("E-Mail").fill(mail.toUpperCase());
  await guest.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(guest.getByText("Du bist schon angemeldet")).toBeVisible();

  // Der Verein sieht die Person und trägt den letzten Platz ein, danach ist ausgebucht
  await page.goto(eventUrl);
  await expect(page.locator("main")).toContainText("Rita Gast");
  await page.getByText("Jemanden eintragen").click();
  await page.locator("main").getByLabel("Vorname und Name").fill("Toni Telefon");
  await page.getByRole("button", { name: "Eintragen", exact: true }).click();
  await expect(page.locator("main")).toContainText("Toni Telefon");
  await guest.goto(link);
  await expect(guest.locator("main")).toContainText("Der Anlass ist ausgebucht.");

  await guest.goto(own);
  await guest.getByRole("button", { name: "Abmelden", exact: true }).click();
  await confirm(guest, "Abmelden");
  await expect(guest.getByRole("heading", { name: "Du bist abgemeldet" })).toBeVisible();
  await guest.goto(link);
  await expect(guest.locator("main")).toContainText("Noch 2 Plätze frei.");
});

test("Anlass mit Preis ohne Konto: offen, bar bezahlt, abgesagt, bar zurück", async ({ page, browser }) => {
  await login(page, ADMIN);
  await page.goto("/admin/events/new");
  await page.locator("input[name=title]").fill(`E2E Kurs ${Date.now()}`);
  await page.locator("input[name=date]").fill(inDays(22));
  await page.getByRole("checkbox", { name: /Auch ohne Konto anmelden/ }).check();
  await page.getByLabel("Preis pro Person ohne Konto").fill("12.50");
  await page.locator("main form button[type=submit]").first().click();
  await expect(page).toHaveURL(/\/events\/[a-z0-9]{20,}(\?|$)/);
  const eventUrl = page.url().split("?")[0]!;
  const link = (await page.locator("main a[href*='/e/']").first().getAttribute("href"))!;

  const guest = await (await browser.newContext({ locale: "de-CH", serviceWorkers: "block" })).newPage();
  await guest.goto(link);
  await expect(guest.locator("main")).toContainText(/CHF\s12\.50 pro Person/);
  await guest.getByLabel("Vorname und Name").fill("Bruno Bar");
  await guest.getByLabel("E-Mail").fill(`e2e-p-${Date.now()}@example.ch`);
  await guest.getByLabel("Anzahl Personen").selectOption("2");
  await guest.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(guest.locator("main")).toContainText(/Offen.*CHF\s25\.00/s);

  await page.goto(eventUrl);
  await page.getByRole("button", { name: "Bruno Bar: bar bezahlt" }).click();
  await confirm(page, "Bar bezahlt");
  await expect(page.locator("main")).toContainText(/Bezahlt CHF\s25\.00 von CHF\s25\.00/);
  await guest.reload();
  await expect(guest.locator("main")).toContainText(/CHF\s25\.00 bezahlt, danke!/);

  // Mit Zahlungen lässt sich der Anlass nur absagen; danach steht, was zurückgeht
  await page.goto(eventUrl);
  await page.getByRole("button", { name: "Löschen", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /löschen/i }).click();
  await expect(page.getByText("Sage ihn stattdessen ab.").first()).toBeVisible();
  await page.goto(eventUrl);
  await page.getByRole("button", { name: "Absagen", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /absagen/i }).click();
  await expect(page.getByText("Noch zurückzuzahlen")).toBeVisible();
  await page.getByRole("button", { name: "Bruno Bar: bar zurückgegeben" }).click();
  await confirm(page, "Bar zurückgegeben");
  await expect(page.getByText("Noch zurückzuzahlen")).toHaveCount(0);
});

test("Stand reservieren ohne Konto @handy: anfragen, freigeben, stornieren, ausschalten", async ({ page, browser }) => {
  await login(page, ADMIN);
  await page.goto("/admin/bookings/guests");
  const save = async () => {
    await page.getByRole("button", { name: "Änderungen speichern" }).click();
    await expect(page.getByText("Gespeichert.").first()).toBeVisible();
  };
  await setSwitch(page, /Reservieren ohne Konto erlauben/, true);
  await setSwitch(page, /Zuerst freigeben/, true);
  await setSwitch(page, /Vor Ort bezahlen/, true);
  await page.getByRole("checkbox", { name: /Indoor Bahn 1/ }).check();
  await save();
  const link = (await page.locator("main a[href*='/r/']").first().getAttribute("href"))!;

  const guest = await (await browser.newContext({ locale: "de-CH", serviceWorkers: "block" })).newPage();
  await guest.goto(link);
  await guest.getByRole("button", { name: /^Indoor Bahn 1/ }).click();
  const free = guest.locator("button:enabled").filter({ hasText: /^\d\d:\d\d/ });
  for (let day = 0; day < 10; day++) {
    // Mindestens drei Tage im Voraus, damit die Stornofrist noch nicht läuft
    await guest.getByRole("button", { name: /nächster Tag/i }).click();
    await guest.waitForTimeout(700);
    if (day >= 2 && (await free.count()) > 0) break;
  }
  await free.first().click();
  await guest.getByLabel("Vorname und Name").fill("Rita Reserviert");
  const send = guest.getByRole("button", { name: "Anfrage senden" });
  await send.click();
  await expect(guest.getByText("Bitte eine gültige E-Mail-Adresse angeben.").first()).toBeVisible();
  await expect(guest.getByLabel("Vorname und Name")).toHaveValue("Rita Reserviert");
  await guest.getByLabel("E-Mail").fill(`e2e-r-${Date.now()}@example.ch`);
  await send.click();
  await expect(guest).toHaveURL(/\/r\/g\//);
  await expect(guest.getByRole("heading", { name: "Anfrage ist beim Verein" })).toBeVisible();

  await page.goto("/admin/bookings");
  await page.locator("main a[href*='/bookings/c']").filter({ hasText: "Rita Reserviert" }).first().click();
  await expect(page).toHaveURL(/\/bookings\/c/);
  await expect(page.locator("main")).toContainText("Ohne Konto");
  await page.getByRole("button", { name: "Freigeben", exact: true }).click();
  await expect(page.locator("main")).toContainText("Bestätigt");
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "Reservation bestätigt" })).toBeVisible();
  await guest.getByRole("button", { name: "Stornieren", exact: true }).click();
  await confirm(guest, "Stornieren");
  await expect(guest.getByRole("heading", { name: "Reservation storniert" })).toBeVisible();

  await page.goto("/admin/bookings/guests");
  await setSwitch(page, /Reservieren ohne Konto erlauben/, false);
  await save();
  await guest.goto(link);
  await expect(guest.locator("body")).toContainText("Hier kann man zurzeit nicht ohne Konto reservieren.");
});

test("Anonyme Umfrage: Mitglied stimmt ab, Vorstand sieht keine Namen", async ({ page, browser }) => {
  const title = `E2E Umfrage ${Date.now()}`;
  await login(page, ADMIN);
  await page.goto("/events/polls/new");
  await page.locator("input[name=title]").fill(title);
  await page.getByLabel("Antwort 1", { exact: true }).fill("Bern");
  await page.getByLabel("Antwort 2", { exact: true }).fill("Thun");
  await page.locator("select[name=results]").selectOption("AFTER_VOTE");
  await setSwitch(page, /Anonym/, true);
  await setSwitch(page, /Benachrichtigen/, false);
  await page.getByRole("button", { name: "Umfrage starten" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const url = page.url();

  const beat = await (await browser.newContext({ locale: "de-CH", serviceWorkers: "block" })).newPage();
  await login(beat, MEMBER);
  await beat.goto(url);
  await expect(beat.locator("main")).toContainText("Das Resultat siehst du, sobald du abgestimmt hast.");
  await beat.getByLabel("Thun").check();
  await beat.getByRole("button", { name: "Abstimmen", exact: true }).click();
  await expect(beat.locator("main")).toContainText("1 · 100");

  await page.reload();
  await expect(page.locator("main")).toContainText("1 · 100");
  expect(await page.content()).not.toContain("Beat Beispiel");
  await page.getByRole("button", { name: "Löschen", exact: true }).click();
  await confirm(page, "Löschen");
  await expect(page).toHaveURL(/\/events\/polls$/);
});

test("Cup: auslosen, veröffentlichen, Duell von Hand entscheiden", async ({ page, browser }) => {
  const name = `E2E Cup ${Date.now()}`;
  await login(page, ADMIN);
  await page.goto("/championship/contests/new");
  await page.getByText("Cup", { exact: true }).click();
  await page.locator("input[name=name]").fill(name);
  await page.locator("select[name=programId]").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Weiter", exact: true }).click();
  await expect(page).toHaveURL(/\/setup$/);
  await page.getByRole("checkbox", { name: "Anna Muster" }).check();
  await page.getByRole("checkbox", { name: "Beat Beispiel" }).check();
  await expect(page.locator("main")).toContainText("2 Personen ausgewählt");
  await page.getByRole("button", { name: "Auslosen", exact: true }).click();
  await expect(page).toHaveURL(/\/contests\/[a-z0-9]{20,}$/);
  const url = page.url();

  const beat = await (await browser.newContext({ locale: "de-CH", serviceWorkers: "block" })).newPage();
  await login(beat, MEMBER);
  await beat.goto("/championship/contests");
  await expect(beat.locator("main")).not.toContainText(name);
  const sw = page.getByRole("switch", { name: /Veröffentlicht/ });
  await sw.click();
  await expect(sw).toBeChecked();
  await beat.goto(url);
  await expect(beat.locator("main")).toContainText("Gegen Anna Muster");
  await expect(beat.getByRole("button", { name: "Von Hand eintragen" })).toHaveCount(0);

  await page.getByRole("button", { name: "Von Hand eintragen" }).click();
  await page.getByLabel("Resultat von Anna Muster").fill("90");
  await page.getByLabel("Resultat von Beat Beispiel").fill("92");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.locator("main")).toContainText("Siegerin oder Sieger");
  await beat.reload();
  await expect(beat.locator("main")).toContainText("Siegerin oder Sieger");
  await page.getByRole("button", { name: "Löschen", exact: true }).click();
  await confirm(page, "Löschen");
  await expect(page).toHaveURL(/\/championship\/contests$/);
});

test("Cup zu viert: Verlierer der Halbfinals schiessen um Platz 3", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto("/championship/contests/new");
  await page.getByText("Cup", { exact: true }).click();
  await page.locator("input[name=name]").fill(`E2E Podest ${Date.now()}`);
  await page.locator("select[name=programId]").selectOption({ index: 1 });
  await setSwitch(page, /Duell um Platz 3/, true);
  await page.getByRole("button", { name: "Weiter", exact: true }).click();
  await expect(page).toHaveURL(/\/setup$/);
  for (const g of ["Gast Eins", "Gast Zwei", "Gast Drei", "Gast Vier"]) {
    await page.getByLabel("Name des Gasts").fill(g);
    await page.getByRole("button", { name: "Gast hinzufügen" }).click();
  }
  await page.getByRole("button", { name: "Auslosen", exact: true }).click();
  await expect(page).toHaveURL(/\/contests\/[a-z0-9]{20,}$/);

  // Immer gewinnt die obere Person: Halbfinals, dann Final und Duell um Platz 3
  const decide = async (section: string, index: number) => {
    const duel = page.locator("section", { has: page.getByRole("heading", { name: new RegExp(`^${section}`) }) });
    const edit = duel.getByRole("button", { name: "Von Hand eintragen" });
    await edit.nth(index).click();
    await duel.getByRole("button", { name: /gewinnt$/ }).first().click();
    await duel.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(duel.getByText("Von Hand entschieden")).toHaveCount(index + 1);
  };
  await decide("Halbfinal", 0);
  await decide("Halbfinal", 1);
  await decide("Duell um Platz 3", 0);
  await expect(page.locator("main")).toContainText(/3\. Platz: Gast/);
  await decide("Final", 0);
  await expect(page.locator("main")).toContainText("Siegerin oder Sieger");
  await expect(page.locator("main")).toContainText(/2\. Platz: Gast/);
  await page.getByRole("button", { name: "Löschen", exact: true }).click();
  await confirm(page, "Löschen");
  await expect(page).toHaveURL(/\/championship\/contests$/);
});

test("Warteliste @handy: ausgebucht, warten, automatisch nachrücken", async ({ page, browser }) => {
  const title = `E2E Grillabend ${Date.now()}`;
  await login(page, ADMIN);
  await page.goto("/admin/events/new");
  await page.locator("input[name=title]").fill(title);
  await page.locator("input[name=date]").fill(inDays(21));
  await page.locator("input[name=capacity]").fill("1");
  await page.getByRole("checkbox", { name: /Auch ohne Konto anmelden/ }).check();
  await page.locator("main form button[type=submit]").first().click();
  await expect(page).toHaveURL(/\/events\/[a-z0-9]{20,}(\?|$)/);
  const url = page.url();
  const link = (await page.locator("main a[href*='/e/']").first().getAttribute("href"))!;
  await page.getByRole("button", { name: "Zusage", exact: true }).click();
  await expect(page.locator("main")).toContainText("Du bist dabei");

  // Mitglied und eine Person ohne Konto warten, in dieser Reihenfolge
  const beat = await (await browser.newContext({ locale: "de-CH", serviceWorkers: "block" })).newPage();
  await login(beat, MEMBER);
  await beat.goto(url);
  await beat.getByRole("button", { name: "Auf die Warteliste" }).click();
  await expect(beat.locator("main")).toContainText("Du bist auf Platz 1 der Warteliste.");
  const guest = await (await browser.newContext({ locale: "de-CH", serviceWorkers: "block" })).newPage();
  await guest.goto(link);
  await expect(guest.locator("main")).toContainText("Der Anlass ist ausgebucht.");
  await guest.getByLabel("Vorname und Name").fill("Wanda Wartet");
  await guest.getByLabel("E-Mail").fill(`e2e-w-${Date.now()}@example.ch`);
  await guest.getByRole("button", { name: "Auf die Warteliste" }).click();
  await expect(guest.getByText("Du bist auf der Warteliste, Wanda Wartet")).toBeVisible();
  await expect(guest.locator("main")).toContainText("Platz 2.");

  // Anna meldet sich ab: Beat rückt nach, Wanda ist als Nächste dran
  await page.reload();
  await expect(page.locator("main")).toContainText("Wanda Wartet");
  await page.getByRole("button", { name: "Absage", exact: true }).click();
  await expect(page.locator("main")).toContainText("Abgemeldet");
  await beat.reload();
  await expect(beat.locator("main")).toContainText("Du bist dabei");
  await guest.reload();
  await expect(guest.locator("main")).toContainText("Platz 1.");
  await beat.getByRole("button", { name: "Absage", exact: true }).click();
  await expect(beat.locator("main")).toContainText("Abgemeldet");
  await guest.reload();
  await expect(guest.getByText("Du bist angemeldet, Wanda Wartet")).toBeVisible();
});
