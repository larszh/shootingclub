import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getT } from "../core";
import dict from "./exchange";
import { exchangeMsgKey, translateExchangeMsg } from "../exchange-msg";

const ROOT = join(__dirname, "../../../..");
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("Wörterbuch «exchange»", () => {
  const keys = Object.keys(dict.de);

  it("hat in allen Sprachen dieselben Schlüssel und Platzhalter, keine leeren Texte", () => {
    expect(keys.length).toBeGreaterThan(200);
    expect(keys.filter((k) => !k.startsWith("exchange."))).toEqual([]);
    for (const l of ["fr", "it", "en"] as const) {
      expect(Object.keys(dict[l]).sort()).toEqual([...keys].sort());
      expect(keys.filter((k) => !dict[l][k]!.trim())).toEqual([]);
      expect(keys.filter((k) => JSON.stringify(placeholders(dict[l][k]!)) !== JSON.stringify(placeholders(dict.de[k]!)))).toEqual([]);
    }
    expect(keys.filter((k) => k.endsWith(".one") && !(k.replace(/\.one$/, ".other") in dict.de))).toEqual([]);
  });

  it("Typografie: kein ß, französische Leerzeichen, englische Anführungszeichen", () => {
    expect(keys.filter((k) => dict.de[k]!.includes("ß"))).toEqual([]);
    expect(keys.filter((k) => /«(?!\u202f)|(?<!\u202f)»| [?!;:](?=\s|$)/.test(dict.fr[k]!))).toEqual([]);
    expect(keys.filter((k) => /[«»]/.test(dict.en[k]!))).toEqual([]);
  });

  it("ist im Übersetzer eingebunden (core.ts)", () => {
    expect(getT("it")("exchange.guest.title")).toBe("Attribuisci gli ospiti");
  });

  it("alle im Code verwendeten Schlüssel existieren", () => {
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? (n === "generated" ? [] : walk(p)) : /\.tsx?$/.test(n) && !n.includes(".test.") && n !== "exchange.ts" ? [p] : [];
    });
    const missing = new Set<string>();
    for (const f of walk(join(ROOT, "src"))) {
      for (const m of readFileSync(f, "utf8").matchAll(/["'`](exchange\.[a-zA-Z0-9_.]*[a-zA-Z0-9])["'`]/g)) {
        const k = m[1]!;
        if (!(k in dict.de) && !(`${k}.one` in dict.de)) missing.add(`${f}: ${k}`);
      }
      // Speicher-Adapter: Schlüssel ohne Präfix
      for (const m of readFileSync(f, "utf8").matchAll(/(?:storageError|codeError)\("([\w.]+)"/g)) {
        if (!(`exchange.storage.${m[1]}` in dict.de)) missing.add(`${f}: ${m[1]}`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it("findet deutsche Meldungen mit Werten, Unbekanntes bleibt", () => {
    expect(exchangeMsgKey("exchange.mimp.", "Zu viele Zeilen (6000). Höchstens 5000 pro Import.")).toEqual({ key: "exchange.mimp.tooManyRows", vars: { n: "6000", max: "5000" } });
    expect(translateExchangeMsg(getT("fr"), "exchange.mimp.", "Etwas anderes")).toBe("Etwas anderes");
  });
});
