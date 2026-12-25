/** Bausteine zum Zusammenführen der Wörterbücher (rein, ohne Texte). */
import { LOCALES, type Locale } from "./locales";

export type Dict = Record<string, string>;
export type ExtraDict = { de?: Dict; fr?: Dict; it?: Dict; en?: Dict };
/** Geladene Wörterbücher: auf dem Server alle, im Browser nur die gebrauchten Sprachen. */
export type DictTable = Partial<Record<Locale, Dict>>;

/**
 * Akzeptiert die Formen, in denen Zusatz-Wörterbücher exportiert werden können:
 * `export default { de, fr, it, en }`, ein benannter Export mit diesem Aufbau oder
 * direkt `export const de = {...}` usw.
 */
export function pickExtra(mod: unknown): ExtraDict {
  const isDictShape = (v: unknown): v is ExtraDict =>
    !!v && typeof v === "object" && ("de" in v || "fr" in v || "it" in v || "en" in v);
  if (!mod || typeof mod !== "object") return {};
  if (isDictShape(mod) && typeof (mod as Record<string, unknown>).de === "object") return mod as ExtraDict;
  const rec = mod as Record<string, unknown>;
  if (isDictShape(rec.default)) return rec.default;
  for (const v of Object.values(rec)) if (isDictShape(v)) return v;
  return {};
}

/** Führt Basis- und Zusatz-Wörterbücher zusammen. Basis-Schlüssel haben Vorrang. */
export function mergeDicts(base: Record<Locale, Dict>, extras: ExtraDict[]): Record<Locale, Dict> {
  const out: Record<Locale, Dict> = { de: {}, fr: {}, it: {}, en: {} };
  for (const l of LOCALES) {
    for (const e of extras) Object.assign(out[l], e[l] ?? {});
    Object.assign(out[l], base[l]);
  }
  return out;
}
