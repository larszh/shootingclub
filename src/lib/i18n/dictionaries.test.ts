import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { baseText, dictionaryKeys, LOCALES } from "./core";
import { dictFile, dictUrls } from "./dict-files";
import { EMERGENCY_TEXTS } from "./emergency";
import { PLACEHOLDER_GUESTS } from "@/modules/scores/guest-assign";

describe("Wörterbuch-Dateien für den Browser", () => {
  it("jede Sprache kennt alle Schlüssel (der Browser lädt nur eine und hat keinen Rückfall)", () => {
    const de = dictionaryKeys("de").sort();
    for (const l of LOCALES) expect(dictionaryKeys(l).sort(), l).toEqual(de);
  });

  it("Adresse enthält den Hash des Inhalts, die Datei alle Texte der Sprache", () => {
    const urls = dictUrls();
    expect(new Set(Object.values(urls)).size).toBe(4);
    for (const l of LOCALES) {
      const f = dictFile(urls[l].replace("/i18n/", ""));
      expect(f?.current).toBe(true);
      expect((JSON.parse(f!.body) as Record<string, string>)["shell.error.title"]).toBe(baseText(l, "shell.error.title"));
    }
  });

  it("alte Adressen liefern den heutigen Inhalt, sind aber als alt markiert; anderes gibt es nicht", () => {
    expect(dictFile("fr-000000000000.json")).toMatchObject({ current: false });
    for (const bad of ["de.json", "xx-000000000000.json", "../core.ts", "de-000000000000.json.map"]) expect(dictFile(bad), bad).toBeNull();
  });

  it("fest hinterlegte Texte stimmen mit dem Wörterbuch überein", () => {
    for (const [key, row] of Object.entries(EMERGENCY_TEXTS)) expect(LOCALES.map((l) => baseText(l, key)), key).toEqual([...row]);
    expect(LOCALES.map((l) => baseText(l, "shooting.common.guest")!.toLowerCase())).toEqual([...PLACEHOLDER_GUESTS]);
  });
});
