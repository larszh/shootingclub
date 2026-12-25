import "server-only";
import { createHash } from "node:crypto";
import { DICTS } from "#i18n-dicts";
import { LOCALES, type Locale } from "./locales";

/**
 * Wörterbuch-Dateien für den Browser: /i18n/<sprache>-<hash>.json. Der Hash hängt nur vom Inhalt ab,
 * ist also in allen Prozessen gleich und ändert sich nur, wenn sich Texte ändern.
 */
type DictFile = { body: string; url: string };
let files: Record<Locale, DictFile> | null = null;

function all(): Record<Locale, DictFile> {
  files ??= Object.fromEntries(
    LOCALES.map((l) => {
      const body = JSON.stringify(DICTS[l] ?? {});
      const hash = createHash("sha256").update(body).digest("hex").slice(0, 12);
      return [l, { body, url: `/i18n/${l}-${hash}.json` }];
    }),
  ) as Record<Locale, DictFile>;
  return files;
}

export function dictUrls(): Record<Locale, string> {
  const f = all();
  return { de: f.de.url, fr: f.fr.url, it: f.it.url, en: f.en.url };
}

/** Datei zu einem Namen. `current: false`: Adresse einer früheren Version, Inhalt ist der heutige. */
export function dictFile(name: string): { body: string; current: boolean } | null {
  const m = /^(de|fr|it|en)-[0-9a-f]{12}\.json$/.exec(name);
  if (!m) return null;
  const f = all()[m[1] as Locale];
  return { body: f.body, current: f.url === `/i18n/${name}` };
}
