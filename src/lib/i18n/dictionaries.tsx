"use client";

import { createContext, use, useContext, useEffect } from "react";
import { DICTS } from "#i18n-dicts";
import { DEFAULT_LOCALE, type Locale } from "./locales";
import type { Dict } from "./merge";

/**
 * Wörterbücher im Browser. Das Root-Layout gibt die Adressen (/i18n/de-<hash>.json) mit, geladen wird
 * nur die Sprache der Seite. Bis sie da ist, wartet das Rendern bzw. die Hydration; sichtbar bleibt so
 * lange das fertige HTML vom Server.
 *
 * Offline: Jede geladene Datei liegt zusätzlich in einem eigenen Cache. Er gehört bewusst nicht dem
 * Service Worker, damit er auch mit einer älteren, noch aktiven Version von sw.js funktioniert.
 */
export type DictUrls = Record<Locale, string>;

const CACHE_NAME = "standchef-i18n";
/** Bei schlechtem Empfang nach dieser Zeit eine ältere gespeicherte Fassung nehmen. */
const STALE_AFTER_MS = 6000;

const UrlsContext = createContext<DictUrls | null>(null);
const pending = new Map<Locale, Promise<void>>();

async function openCache(): Promise<Cache | null> {
  try {
    return typeof caches === "undefined" ? null : await caches.open(CACHE_NAME);
  } catch {
    return null; // privater Modus oder kein HTTPS
  }
}

async function readCached(locale: Locale, url: string | null): Promise<Dict> {
  const cache = await openCache();
  if (!cache) throw new Error("i18n: kein Cache");
  const hit = url ? await cache.match(url) : undefined;
  if (hit) return (await hit.json()) as Dict;
  if (!url) {
    const key = (await cache.keys()).find((r) => new URL(r.url).pathname.startsWith(`/i18n/${locale}-`));
    const old = key ? await cache.match(key) : undefined;
    if (old) return (await old.json()) as Dict;
  }
  throw new Error("i18n: nicht im Cache");
}

/** Lädt die Datei und legt sie für offline ab (ältere Fassungen derselben Sprache fallen weg). */
async function fetchAndStore(locale: Locale, url: string): Promise<Response> {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw new Error(`i18n: ${res.status}`);
  const copy = res.clone();
  void (async () => {
    try {
      const cache = await openCache();
      if (!cache) return;
      await cache.put(url, copy);
      const path = new URL(url, location.origin).pathname;
      for (const r of await cache.keys()) {
        const p = new URL(r.url).pathname;
        if (p !== path && p.startsWith(`/i18n/${locale}-`)) await cache.delete(r);
      }
    } catch {
      // Speicher voll oder gesperrt: nur offline ein Nachteil
    }
  })();
  return res;
}

const parse = (r: Response) => r.json() as Promise<Dict>;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Netz und gespeicherte Fassung gleichzeitig, was zuerst da ist, zählt. */
async function load(locale: Locale, url: string): Promise<Dict> {
  const network = fetchAndStore(locale, url).then(parse)
    // Netz weg: lieber eine ältere Fassung als gar keine, sonst noch ein Versuch
    .catch(() => readCached(locale, null).catch(() => wait(1500).then(() => fetchAndStore(locale, url)).then(parse)));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<Dict>((resolve, reject) => {
    timer = setTimeout(() => readCached(locale, null).then(resolve, reject), STALE_AFTER_MS);
  });
  try {
    return await Promise.any([network, readCached(locale, url), slow]);
  } finally {
    clearTimeout(timer);
  }
}

/** Lädt eine Sprache (einmal) in die Tabelle. Nach einem Fehler darf der nächste Aufruf es neu versuchen. */
export function loadDictionary(locale: Locale, url: string): Promise<void> {
  let p = pending.get(locale);
  if (!p) {
    p = load(locale, url).then((d) => {
      DICTS[locale] = d;
    });
    p.catch(() => pending.delete(locale));
    pending.set(locale, p);
  }
  return p;
}

export function hasDictionary(locale: Locale): boolean {
  return !!DICTS[locale];
}

export function useDictUrls(): DictUrls | null {
  return useContext(UrlsContext);
}

const combined = new Map<string, Promise<unknown>>();

/** Ein einziges, gemerktes Promise für alle fehlenden Sprachen (null = alles da). */
export function missingDictionaries(locales: readonly Locale[], urls: DictUrls): Promise<unknown> | null {
  const missing = locales.filter((l) => !DICTS[l]);
  if (!missing.length) return null;
  const key = missing.join();
  let p = combined.get(key);
  if (!p) {
    p = Promise.all(missing.map((l) => loadDictionary(l, urls[l])));
    p.catch(() => combined.delete(key));
    combined.set(key, p);
  }
  return p;
}

/**
 * Wartet, bis die Sprachen geladen sind, und rendert erst dann die Kinder. Auf dem Server ist immer
 * alles da. Zwei Dinge sind Absicht:
 * - eigene Komponente ohne weitere Hooks: use() steht hier bedingt, Hooks danach ergeben Fehler #467
 * - ein use() für alle Sprachen: React merkt sich Promises nach Position. Mit einem pro Sprache fiele
 *   beim erneuten Rendern eine weg, und die nächste würde nicht mehr abgewartet.
 */
export function DictionaryGate({ locales, urls, children }: { locales: readonly Locale[]; urls: DictUrls; children: React.ReactNode }) {
  const wait = typeof window === "undefined" ? null : missingDictionaries(locales, urls);
  if (wait) use(wait);
  return children;
}

/** Im Root-Layout um den App-Inhalt: stellt die Sprache der Seite bereit, bevor die Kinder rendern. */
export function Dictionaries({ locale, urls, children }: { locale: Locale; urls: DictUrls; children: React.ReactNode }) {
  // Andere Sprachen brauchen Deutsch zusätzlich, aber nicht sofort: die Offline-Seiten sind auf Deutsch
  // vorgerendert, und einzelne deutsche Meldungen werden anhand der Texte erkannt (localizeMessage).
  useEffect(() => {
    if (locale === DEFAULT_LOCALE) return;
    const id = setTimeout(() => void loadDictionary(DEFAULT_LOCALE, urls[DEFAULT_LOCALE]).catch(() => undefined), 2000);
    return () => clearTimeout(id);
  }, [locale, urls]);

  return (
    <UrlsContext.Provider value={urls}>
      <DictionaryGate locales={[locale]} urls={urls}>{children}</DictionaryGate>
    </UrlsContext.Provider>
  );
}
