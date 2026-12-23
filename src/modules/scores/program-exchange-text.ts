/** Fehler einer Programm-Datei in der Sprache von `t` (Schlüssel «exchange.prog.»). */
import type { TFunction } from "@/lib/i18n/core";
import { PROGRAM_FILE_MAX_BYTES, type ProgramFileError } from "./program-exchange";

export const PROGRAM_FILE_MAX_KB = Math.round(PROGRAM_FILE_MAX_BYTES / 1024);

export function programFileErrorText(t: TFunction, e: ProgramFileError): string {
  if (e.code !== "invalid") return t(`exchange.prog.err.${e.code}`, { kb: PROGRAM_FILE_MAX_KB });
  const fields = (e.fields ?? []).map((f) => {
    const field = t(`exchange.prog.f.${f.field}`);
    return f.stage ? t("exchange.prog.f.stage", { n: f.stage, field }) : field;
  });
  return t("exchange.prog.err.invalid", { fields: fields.join(", ") });
}
