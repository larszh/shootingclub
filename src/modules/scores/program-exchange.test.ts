import { describe, expect, it } from "vitest";
import { getT } from "@/lib/i18n/core";
import { buildProgramFile, findSameName, parseProgramFile, PROGRAM_FILE_MAX_BYTES, type ProgramRow } from "./program-exchange";
import { programFileErrorText } from "./program-exchange-text";
import { DEFAULT_ZONES, stageZones } from "./types";

const row: ProgramRow & Record<string, unknown> = {
  id: "geheim-id", tenantId: "geheim-verein", createdById: "geheim-person",
  name: "Obligatorisch 300 m", description: null, discipline: "RIFLE", weaponNote: "Stgw 90", scoringMode: "RINGS_INT",
  stagesJson: JSON.stringify([{ name: "Einzelfeuer", distanceM: 300, shots: 5, maxPerShot: 5, position: "PRONE" }]),
  officialKind: "OP", passMinScore: 42, passMaxZeros: 3,
};
const file = (program: unknown, extra: Record<string, unknown> = {}) => JSON.stringify({ format: "standchef-program", version: 1, program, ...extra });
const base = { name: "Test", discipline: "PISTOL", scoringMode: "RINGS_INT", stages: [{ name: "S1", distanceM: 25, shots: 5, maxPerShot: 10 }] };

describe("Programm-Austausch", () => {
  it("Export enthält nur das Programm und lässt sich wieder einlesen", () => {
    const text = buildProgramFile(row)!;
    expect(text).not.toContain("geheim");
    const res = parseProgramFile(text);
    expect(res).toMatchObject({ ok: true, program: { name: "Obligatorisch 300 m", weaponNote: "Stgw 90", officialKind: "OP", passMinScore: 42, passMaxZeros: 3, stages: [{ name: "Einzelfeuer", shots: 5, maxPerShot: 5 }] } });
    expect(buildProgramFile({ ...row, stagesJson: "[]" })).toBeNull();
  });

  it("Zonen bleiben erhalten, unbekannte Felder und IDs werden verworfen", () => {
    const zones = [{ key: "A", label: "Treffer", points: 7 }, { key: "X", label: "Geisel", points: -7 }];
    const res = parseProgramFile("\uFEFF" + file({ ...base, scoringMode: "ZONES", id: "x", tenantId: "y", stages: [{ ...base.stages[0], zones, id: "z" }] }));
    if (!res.ok) throw new Error("ungültig");
    expect(stageZones(res.program.stages[0]!)).toEqual(zones);
    expect(res.program.stages[0]!.maxPerShot).toBe(7);
    expect(JSON.stringify(res.program)).not.toMatch(/"(id|tenantId)"/);
    expect(DEFAULT_ZONES.length).toBeGreaterThan(0);
  });

  it("weist fremde, zu grosse und neuere Dateien ab", () => {
    const code = (text: string) => {
      const r = parseProgramFile(text);
      return r.ok ? "ok" : r.error.code;
    };
    expect(code("kein json")).toBe("notJson");
    expect(code("[1]")).toBe("notProgram");
    expect(code(JSON.stringify({ name: "x" }))).toBe("notProgram");
    expect(code(file(base, { version: 2 }))).toBe("version");
    expect(code(file(base, { version: "1" }))).toBe("notProgram");
    expect(code(file(null))).toBe("notProgram");
    expect(code(" ".repeat(PROGRAM_FILE_MAX_BYTES + 1))).toBe("tooLarge");
    expect(code(file(base))).toBe("ok");
  });

  it("nennt ungültige Felder in der Sprache der Person", () => {
    const r = parseProgramFile(file({ ...base, discipline: "LASER", passMinScore: "", stages: [base.stages[0], { name: "", distanceM: 25, shots: 0 }] }));
    if (r.ok) throw new Error("gültig");
    expect(r.error).toEqual({ code: "invalid", fields: [{ field: "passMinScore" }, { field: "discipline" }, { field: "name", stage: 2 }, { field: "shots", stage: 2 }] });
    expect(programFileErrorText(getT("de"), r.error)).toBe("Das Programm in der Datei ist nicht vollständig oder ungültig: Mindestpunkte, Disziplin, Serie 2 (Name), Serie 2 (Schusszahl).");
    expect(programFileErrorText(getT("en"), r.error)).toContain("series 2 (number of shots)");
  });

  it("erkennt gleiche Namen unabhängig von Schreibweise", () => {
    expect(findSameName(" obligatorisch  300 M ", ["OP", "Obligatorisch 300 m"])).toBe("Obligatorisch 300 m");
    expect(findSameName("Neu", ["OP"])).toBeNull();
    expect(findSameName(" ", [" "])).toBeNull();
  });
});
