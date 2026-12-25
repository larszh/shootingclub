import { expect, test } from "@playwright/test";
import { register } from "./helpers";

test("Anmelden mit Fingerabdruck @handy: einrichten, anmelden, entfernen", async ({ page, context }) => {
  // Virtuelles Gerät, das jede Prüfung (Fingerabdruck, Gesicht) bestätigt.
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  const { password } = await register(page, "Pia Passkey");

  await page.goto("/me/security");
  await page.getByRole("button", { name: "Fingerabdruck oder Gesicht: Einrichten" }).click();
  const form = page.locator("form", { has: page.getByLabel("Zur Sicherheit dein Passwort") });
  await form.locator("input[name=password]").fill("falsch-falsch");
  await form.getByRole("button", { name: "Weiter" }).click();
  await expect(form.getByText("Stimmt nicht")).toBeVisible();
  await form.locator("input[name=password]").fill(password);
  await form.getByRole("button", { name: "Weiter" }).click();
  await expect(page.getByText(/Eingerichtet am/)).toBeVisible();

  await context.clearCookies();
  await page.goto("/login?next=/me/security");
  const button = page.getByRole("button", { name: "Mit Fingerabdruck oder Gesicht" });
  // Gerät bestätigt die Person nicht: kein Zugang
  await cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: false });
  await button.click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ }).first()).toBeVisible({ timeout: 70_000 });
  await expect(page).toHaveURL(/\/login/);
  await cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: true });
  await button.click();
  await expect(page).toHaveURL(/\/me\/security/);
  await expect(page.getByText(/zuletzt benutzt am/)).toBeVisible();

  await page.getByRole("button", { name: /^Entfernen:/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Entfernen" }).click();
  await expect(page.getByText(/Eingerichtet am/)).toHaveCount(0);
  await context.clearCookies();
  await page.goto("/login");
  await button.click();
  await expect(page.getByText(/gibt es bei Standchef nicht mehr/)).toBeVisible();
});
