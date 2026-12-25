import { isNoise, safeError, safeRoute, type RawError } from "./sanitize";

/** Höchstens so viele Meldungen pro geladener Seite. */
let left = 5;
const sent = new Set<string>();

/** Fehler im Browser ans Betriebsprotokoll melden: gesäubert, ohne Personendaten, wirft nie. */
export function reportClientError(error: RawError | null | undefined): void {
  try {
    if (!error || left <= 0 || isNoise(error) || !navigator.onLine) return;
    const e = safeError(error);
    const key = `${e.name}|${e.message}`;
    if (sent.has(key)) return;
    sent.add(key);
    left--;
    void fetch("/api/errors", {
      method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...e, route: safeRoute(location.pathname) }),
    }).catch(() => undefined);
  } catch {
    // Melden darf nie selbst zum Fehler werden
  }
}
