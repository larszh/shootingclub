import { baseEntries, type TFunction } from "./core";

// ---------------------------------------------------------------------------
// Deutsche Meldungen aus reinen Funktionen nachträglich übersetzen
// ---------------------------------------------------------------------------

type Pattern = { key: string; re: RegExp; names: string[]; literal: number };

/** Platzhalter, die immer Zahlen sind (alle anderen treffen beliebigen Text). */
const NUMERIC = new Set(["n", "max", "line"]);
const patternCache = new Map<string, Pattern[]>();

function patternsFor(prefix: string): Pattern[] {
  let list = patternCache.get(prefix);
  if (!list) {
    const entries = baseEntries("de", prefix);
    if (!entries.length) return []; // Browser: Deutsch noch nicht geladen
    list = entries
      .map(([key, text]) => {
        const names: string[] = [];
        const src = text.split(/(\{\w+\})/).map((part) => {
          const m = /^\{(\w+)\}$/.exec(part);
          if (!m) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          names.push(m[1]!);
          return NUMERIC.has(m[1]!) ? "(\\d+)" : "(.+?)";
        }).join("");
        return { key, re: new RegExp(`^${src}$`, "s"), names, literal: text.replace(/\{\w+\}/g, "").length };
      })
      // Meldungen mit mehr festem Text zuerst (genauere Muster)
      .sort((a, b) => b.literal - a.literal);
    patternCache.set(prefix, list);
  }
  return list;
}

/** Schlüssel und Platzhalterwerte zu einer deutschen Meldung mit diesem Schlüssel-Präfix, sonst null. */
export function exchangeMsgKey(prefix: string, msg: string): { key: string; vars: Record<string, string> } | null {
  for (const p of patternsFor(prefix)) {
    const m = p.re.exec(msg);
    if (m) return { key: p.key, vars: Object.fromEntries(p.names.map((n, i) => [n, m[i + 1] ?? ""])) };
  }
  return null;
}

/** Übersetzt eine deutsche Meldung; unbekannte Meldungen bleiben unverändert. */
export function translateExchangeMsg(t: TFunction, prefix: string, msg: string): string {
  const hit = exchangeMsgKey(prefix, msg);
  return hit ? t(hit.key, hit.vars) : msg;
}
