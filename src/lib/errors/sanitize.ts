/**
 * Fehlermeldungen für das Betriebsprotokoll säubern. Reine Funktionen, auch im Browser nutzbar.
 * Ziel: genug, um den Fehler zu finden, aber keine Personendaten, Links oder Schlüssel.
 */

const MAX_MESSAGE = 500;
const MAX_STACK = 2000;

/** Pfad ohne Parameter, IDs und geheime Links: /r/g/AbC…9 wird zu /r/g/[id]. */
export function safeRoute(path: string | null | undefined): string | null {
  if (!path || !path.startsWith("/")) return null;
  const clean = path.split(/[?#]/)[0]!.split("/").map((seg) => (/^\[.*\]$/.test(seg) || /^\(.*\)$/.test(seg) ? seg : /^\d+$/.test(seg) || seg.length > 24 || (seg.length >= 12 && /\d/.test(seg)) ? "[id]" : seg.replace(/[^A-Za-z0-9._~-]/g, "")));
  return clean.join("/").slice(0, 191) || "/";
}

/** E-Mails, Adressen von Links, lange Schlüssel und Nummern unkenntlich machen. */
export function maskText(s: string): string {
  return s
    .replace(/[^\s@<>"'`]+@[^\s@<>"'`]+\.[^\s@<>"'`,;)]+/g, "[mail]")
    .replace(/\bhttps?:\/\/[^\s"'`)]+/g, "[link]")
    .replace(/\b(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{16,}\b/g, "[id]")
    .replace(/\+?\d[\d ./'’]{7,}\d/g, "[nr]");
}

export type RawError = { name?: unknown; message?: unknown; stack?: unknown };
export type SafeError = { name: string; message: string; stack: string | null };

export function safeError(e: RawError): SafeError {
  const name = (typeof e.name === "string" && /^[\w$.]{1,80}$/.test(e.name) ? e.name : "Error");
  let message = typeof e.message === "string" ? e.message : "";
  if (name.startsWith("PrismaClient")) {
    // Prisma zeigt die ganze Abfrage samt Werten: nur die letzte Zeile sagt, was schiefging.
    message = message.split("\n").map((l) => l.trim()).filter(Boolean).at(-1) ?? "";
  }
  // Werte in Anführungszeichen sind oft Eingaben («Unknown column 'x'» bleibt mit kurzem Wort lesbar)
  message = maskText(message).replace(/(["'`«])([^"'`»\n]{40,})(["'`»])/g, "$1[…]$3").replace(/\s+/g, " ").trim().slice(0, MAX_MESSAGE);
  const stack = typeof e.stack === "string"
    ? e.stack.split("\n").map((l) => l.trim()).filter((l) => /^at\s|^[\w$./<>]*@/.test(l)).slice(0, 12)
      // Nur Dateiname und Stelle: absolute Pfade und Adressen sagen nichts und könnten Schlüssel enthalten
      .map((l) => l.replace(/(?:file|https?|webpack-internal):\/{2,3}[^\s)]*\//g, "").replace(/\(?\/[^\s()]*\/([^/\s()]+)\)?/g, "($1)").slice(0, 200)).join("\n").slice(0, MAX_STACK) || null
    : null;
  return { name, message: message || "(ohne Meldung)", stack };
}

/** Fehler, die nichts über die App aussagen: abgebrochene Anfragen, Funkloch, alte Seite nach einem Update, Browser-Erweiterungen. */
export function isNoise(e: RawError): boolean {
  const text = `${typeof e.name === "string" ? e.name : ""}: ${typeof e.message === "string" ? e.message : ""}`;
  return /abort|ECONNRESET|EPIPE|premature close|failed to fetch|load failed|networkerror|network connection|failed to load|loading (css )?chunk|dynamically imported module|importing a module script|failed to find server action|ResizeObserver loop|^Script error|: Script error|extension:\/\//i.test(text);
}
