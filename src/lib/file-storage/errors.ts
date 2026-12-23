/**
 * Übersetzbare Fehler der Speicher-Adapter. `message` bleibt der deutsche Text (Logs, bisherige
 * Aufrufer), dazu trägt der Fehler Schlüssel und Platzhalter für storageErrorText().
 * Wörterbuch: src/lib/i18n/extra/exchange.ts (Namensraum «exchange.storage.»).
 */
import { interpolate, type TFunction } from "@/lib/i18n/core";
import dict from "@/lib/i18n/extra/exchange";
import { StorageError, type StorageErrorCode, type StorageErrorText } from "./types";

const PREFIX = "exchange.storage.";
const german: TFunction = (key, vars) => interpolate(dict.de[key] ?? key, vars);

function resolve(t: TFunction, text: StorageErrorText): string {
  const translated = Object.fromEntries(Object.entries(text.varKeys ?? {}).map(([name, key]) => [name, t(PREFIX + key)]));
  return t(PREFIX + text.key, { ...text.vars, ...translated });
}

/**
 * Fehler mit Meldung aus dem Wörterbuch. `vars` sind feste Werte (Host, Bucket, Status),
 * `varKeys` Platzhalter, die selbst übersetzt werden (z.B. Feldbezeichnung), beide ohne Präfix.
 */
export function storageError(key: string, code: StorageErrorCode, vars?: Record<string, string | number>, varKeys?: Record<string, string>): StorageError {
  const text: StorageErrorText = { key, vars, varKeys };
  return new StorageError(resolve(german, text), code, text);
}

/** Meldung eines Speicherfehlers in der Sprache von `t` (ohne Schlüssel: gespeicherter Text). */
export function storageErrorText(t: TFunction, e: StorageError): string {
  return e.text ? resolve(t, e.text) : e.message;
}
