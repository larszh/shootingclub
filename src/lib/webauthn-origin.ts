/**
 * Für welche Adresse Passkeys gelten. Massgebend ist APP_URL, nie der Host der Anfrage.
 * `www.` und die Adresse ohne `www.` teilen sich dieselben Passkeys.
 */
export function relyingParty(appUrl: string): { rpID: string; origins: string[] } {
  const u = new URL(appUrl);
  const rpID = u.hostname.replace(/^www\./, "");
  const port = u.port ? `:${u.port}` : "";
  const hosts = rpID === "localhost" ? [rpID] : [rpID, `www.${rpID}`];
  return { rpID, origins: hosts.map((h) => `${u.protocol}//${h}${port}`) };
}
