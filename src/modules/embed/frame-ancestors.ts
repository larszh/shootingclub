/*
 * Wird von next.config.ts geladen: Diese Datei darf nichts importieren. Der Konfigurations-Lader
 * kann Module, die von hier aus importiert würden, nicht auflösen (die App startet dann nicht).
 */

/**
 * Erlaubte frame-ancestors aus EMBED_FRAME_ANCESTORS (Leerzeichen- oder Komma-getrennt, ein
 * abschliessender «/» wird entfernt). Unzulässige Einträge werden verworfen (Schutz gegen
 * Header-Injection) und an onInvalid gemeldet. Nur ohne Wert gilt «*»; ist ein Wert gesetzt, aber
 * kein Eintrag gültig, gilt «'self'» (fail closed). Die eigene Origin ('self') ist immer erlaubt
 * (Live-Vorschau unter /admin/embed), ausser bei «'none'».
 */
export function frameAncestors(raw: string | null | undefined, onInvalid?: (entries: string[]) => void) {
  const entries = (raw ?? "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((s) => (/^https?:\/\//i.test(s) ? s.replace(/\/+$/, "") : s));
  if (!entries.length) return "*";
  const valid = (s: string) =>
    /^(\*|'self'|'none'|https?:\/\/(\*\.)?[a-z0-9.-]+(:\d{1,5})?|(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?)$/i.test(s);
  const ok = entries.filter(valid);
  const bad = entries.filter((s) => !valid(s));
  if (bad.length) onInvalid?.(bad);
  if (ok.includes("'none'")) return "'none'";
  if (ok.includes("*")) return "*";
  return ["'self'", ...ok.filter((s) => s !== "'self'")].join(" ");
}
