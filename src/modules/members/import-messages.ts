/**
 * Meldungen des Mitglieder-Imports übersetzen. Lesen, Zuordnung und Prüfung (import.ts, xlsx.ts)
 * liefern deutsche Meldungen; an der Grenze zur Oberfläche (import-actions.ts) werden sie anhand des
 * deutschen Texts in die Sprache der Person übertragen (Schlüssel exchange.mimp.*).
 * Auf Deutsch bleibt jede Meldung genau, wie sie ist.
 */
import type { TFunction } from "@/lib/i18n/core";
import { exchangeMsgKey } from "@/lib/i18n/extra/exchange";
import { trMsg } from "@/lib/i18n/extra/admin1/msg";

const PREFIX = "exchange.mimp.";

/** Feldnamen, die in deutschen Meldungen vorkommen → Übersetzungsschlüssel. */
const FIELD_KEY: Record<string, string> = {
  Name: "adm1.common.name",
  Geburtsdatum: "adm1.import.field.birthDate",
  Eintritt: "adm1.import.field.joinedAt",
  Austritt: "adm1.import.field.leftAt",
  phone: "adm1.import.field.phone",
  street: "adm1.import.field.street",
  zip: "adm1.import.field.zip",
  city: "adm1.import.field.city",
  memberNumber: "adm1.import.field.memberNumber",
  licenseNumber: "adm1.import.field.licenseNumber",
  category: "adm1.import.field.category",
  note: "adm1.import.field.note",
};

/** Eine Meldung in der Sprache von `t`; unbekannte Meldungen bleiben unverändert. */
export function localizeMemberImportMessage(t: TFunction, msg: string, locale: string): string {
  if (locale === "de") return msg;
  const hit = exchangeMsgKey(PREFIX, msg);
  // Übrige Meldungen (z.B. «Zu viele Versuche …») stehen im Wörterbuch der Verwaltung.
  if (!hit) return trMsg(t, msg);
  const fieldKey = hit.vars.field ? FIELD_KEY[hit.vars.field] : undefined;
  return t(hit.key, fieldKey ? { ...hit.vars, field: t(fieldKey) } : hit.vars);
}

/** Ersatznamen für Spalten ohne Überschrift («Spalte 3»). */
export function localizeColumnNames(t: TFunction, headers: string[]): string[] {
  return headers.map((h) => {
    const m = /^Spalte (\d+)$/.exec(h);
    return m ? t("exchange.mimp.column", { n: m[1]! }) : h;
  });
}
