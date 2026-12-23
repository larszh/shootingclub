/**
 * Programm-Austausch zwischen Vereinen als JSON-Datei: reine Funktionen (ohne DB, getestet).
 *
 * Die Datei enthält nur das Programm selbst – keine IDs, keinen Verein, keine Person, keine Resultate.
 * Beim Einlesen gilt dieselbe Prüfung wie im Programm-Editor (programInputSchema); unbekannte Felder
 * werden verworfen. Neue, unverträgliche Fassungen des Formats erhöhen PROGRAM_FILE_VERSION.
 */
import { parseStages, programInputSchema, type ProgramInput } from "./types";

export const PROGRAM_FILE_FORMAT = "standchef-program";
export const PROGRAM_FILE_VERSION = 1;
/** Grösser wird auch ein Programm mit 30 Serien und eigenen Zonen nicht. */
export const PROGRAM_FILE_MAX_BYTES = 200 * 1024;

export type ProgramRow = {
  name: string;
  description: string | null;
  discipline: string;
  weaponNote: string | null;
  scoringMode: string;
  stagesJson: string;
  officialKind: string | null;
  passMinScore: number | null;
  passMaxZeros: number | null;
};

/** Text in der Sprache der Person: Schlüssel unter «exchange.prog.» mit Platzhaltern. */
export type ProgramFileError = {
  code: "tooLarge" | "notJson" | "notProgram" | "version" | "invalid";
  /** Nur bei «invalid»: betroffene Felder (höchstens 5), `stage` = Nummer der Serie ab 1 */
  fields?: Array<{ field: string; stage?: number }>;
};

export type ProgramFileResult = { ok: true; program: ProgramInput } | { ok: false; error: ProgramFileError };

/** Dateiinhalt eines Programms, oder null, wenn es keine gültigen Serien hat. */
export function buildProgramFile(p: ProgramRow): string | null {
  const stages = parseStages(p.stagesJson);
  if (!stages.length) return null;
  const program = {
    name: p.name,
    description: p.description ?? undefined,
    discipline: p.discipline,
    weaponNote: p.weaponNote ?? undefined,
    scoringMode: p.scoringMode,
    stages,
    officialKind: p.officialKind,
    passMinScore: p.passMinScore,
    passMaxZeros: p.passMaxZeros,
  };
  return `${JSON.stringify({ format: PROGRAM_FILE_FORMAT, version: PROGRAM_FILE_VERSION, program }, null, 2)}\n`;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Felder, für die es eine übersetzte Bezeichnung gibt (exchange.prog.f.*). */
const KNOWN_FIELDS = new Set(["name", "description", "discipline", "weaponNote", "scoringMode", "stages", "officialKind", "passMinScore", "passMaxZeros"]);
const KNOWN_STAGE_FIELDS = new Set(["name", "distanceM", "shots", "maxPerShot", "timeLimitSec", "position", "targetName", "note", "zones"]);

function issueField(path: readonly PropertyKey[]): { field: string; stage?: number } {
  const [first, index, sub] = path;
  if (first === "stages" && typeof index === "number") {
    return { field: typeof sub === "string" && KNOWN_STAGE_FIELDS.has(sub) ? sub : "stages", stage: index + 1 };
  }
  return { field: typeof first === "string" && KNOWN_FIELDS.has(first) ? first : "program" };
}

/** Liest eine Programm-Datei. Prüft Grösse, Format, Fassung und danach das Programm wie im Editor. */
export function parseProgramFile(text: string): ProgramFileResult {
  const fail = (error: ProgramFileError): ProgramFileResult => ({ ok: false, error });
  if (new TextEncoder().encode(text).length > PROGRAM_FILE_MAX_BYTES) return fail({ code: "tooLarge" });
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return fail({ code: "notJson" });
  }
  if (!isObject(raw) || raw.format !== PROGRAM_FILE_FORMAT || typeof raw.version !== "number" || !Number.isInteger(raw.version) || raw.version < 1) return fail({ code: "notProgram" });
  if (raw.version > PROGRAM_FILE_VERSION) return fail({ code: "version" });
  if (!isObject(raw.program)) return fail({ code: "notProgram" });

  // Das Editor-Schema wandelt Text in Zahlen um; aus "" würde dabei eine Bestehensgrenze 0.
  const program = raw.program;
  const badRules = (["passMinScore", "passMaxZeros"] as const).filter((k) => program[k] !== undefined && program[k] !== null && typeof program[k] !== "number");
  const parsed = programInputSchema.safeParse(program);
  if (parsed.success && !badRules.length) return { ok: true, program: parsed.data };

  const fields: Array<{ field: string; stage?: number }> = badRules.map((field) => ({ field }));
  for (const issue of parsed.success ? [] : parsed.error.issues) {
    const f = issueField(issue.path);
    if (!fields.some((x) => x.field === f.field && x.stage === f.stage)) fields.push(f);
  }
  return fail({ code: "invalid", fields: fields.slice(0, 5) });
}

/** Vergleichsform eines Programmnamens (Gross-/Kleinschreibung und Leerzeichen egal). */
export function programNameKey(name: string): string {
  return name.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Vorhandener Name, der gleich lautet, sonst null. */
export function findSameName(name: string, existing: readonly string[]): string | null {
  const key = programNameKey(name);
  return key ? (existing.find((e) => programNameKey(e) === key) ?? null) : null;
}
