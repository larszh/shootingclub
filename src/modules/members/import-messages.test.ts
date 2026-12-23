import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getT } from "@/lib/i18n/core";
import { exchangeMsgKey } from "@/lib/i18n/extra/exchange";
import { mapRows, readCsvBytes, suggestMapping } from "./import";
import { localizeColumnNames, localizeMemberImportMessage } from "./import-messages";

const TODAY = "2026-10-29";
const bytes = (s: string) => new TextEncoder().encode(s);

describe("Meldungen des Mitglieder-Imports", () => {
  it("jede Meldung einer Zeile ist übersetzbar, Deutsch bleibt unverändert", () => {
    const table = readCsvBytes(bytes([
      "Vorname;Nachname;E-Mail;Geburtsdatum;Eintritt;Status;Mitgliedernummer;PLZ",
      "Anna;Muster;kaputt;32.13.1980;gestern;Zauberer;1;1234567890123",
      ";;a@b.ch;01.01.2099;;;1;",
      "Beat;Beispiel;a@b.ch;;;;2;",
      "Carl;Doppelt;;;;;3;",
      "Carl;Doppelt;;;;;4;",
    ].join("\n")));
    const all = mapRows(table.rows, suggestMapping(table.headers, "excel"), TODAY).flatMap((r) => [...r.errors, ...r.warnings]);
    expect(all.length).toBeGreaterThanOrEqual(10);
    expect(all.filter((m) => !exchangeMsgKey("exchange.mimp.", m))).toEqual([]);
    for (const m of all) expect(localizeMemberImportMessage(getT("de"), m, "de")).toBe(m);
    const en = all.map((m) => localizeMemberImportMessage(getT("en"), m, "en"));
    expect(en).toContain("Email “kaputt” invalid – imported without email");
    expect(en).toContain("Date of birth “32.13.1980” not recognised – left empty");
    expect(en).toContain("Postcode shortened (max. 12 characters)");
    expect(en).toContain("Same name as row 5 (no email or date of birth) – please check");
  });

  it("alle festen Meldungen aus Aktionen, CSV- und Excel-Leser haben einen Eintrag", () => {
    const missing: string[] = [];
    for (const f of ["import.ts", "import-actions.ts", "xlsx.ts"]) {
      const src = readFileSync(join(__dirname, f), "utf8");
      for (const m of src.matchAll(/(?:fail|new Error|errors\.push|warnings\.push)\(\s*(?:"([^"]+)"|`([^`]+)`)/g)) {
        // Werte einsetzen: Zahlen für Zeilen und Grenzen, sonst Text
        const text = m[1] ?? m[2]!.replace(/\$\{(all\.length - 1|rows\.length|IMPORT_MAX_ROWS|prev|max)\}/g, "5").replace(/\$\{label\}/g, "Eintritt").replace(/\$\{k === [^}]*\}/g, "Name").replace(/\$\{[^}]*\}/g, "x");
        if (text !== "too large" && !exchangeMsgKey("exchange.mimp.", text)) missing.push(`${f}: ${text}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("Drosselung und Ersatznamen für Spalten", () => {
    expect(localizeMemberImportMessage(getT("en"), "Zu viele Versuche. Bitte in 5 Minuten erneut versuchen.", "en")).not.toContain("Versuche");
    expect(localizeColumnNames(getT("fr"), ["Nom", "Spalte 2"])).toEqual(["Nom", "Colonne 2"]);
    expect(localizeColumnNames(getT("de"), ["Spalte 2"])).toEqual(["Spalte 2"]);
  });
});
