import { describe, expect, it } from "vitest";
import { diameterFits, headerUnit, hitFitsValue, hitFromMm, positionState } from "./positions";
import { planImport } from "./plan";
import { readScoreFile, type ScoreField } from "./parse";

const enc = (s: string) => new TextEncoder().encode(s);
const stage = (shots: number) => ({ name: "Serie", distanceM: 10, shots, maxPerShot: 10 });
const M: ScoreField[] = ["name", "shotNo", "shotValue", "x", "y"];
/** Luftgewehr: Ringbreite 2.275 mm bei 45.5 mm Durchmesser */
const FILE = "Name;Schuss;Wert;X;Y\nA B;1;10;0;0\nA B;2;9;2,9;0\nA B;3;8;0;-5";
const plan = (csv: string, diameter: number | null, mode = "RINGS_INT") =>
  planImport(readScoreFile(enc(csv)), { layout: "shots", mapping: M, discipline: null, targetDiameterMm: diameter }, { stages: [stage(3)], scoringMode: mode }, () => ({ kind: "guest" }));

describe("Trefferlage im Import", () => {
  it("Einheit aus dem Spaltennamen", () => {
    expect(["X (mm)", "Y_mm", "xmm"].map(headerUnit)).toEqual(["mm", "mm", "mm"]);
    expect(["X (in)", "xin", "Y MOA", "x cm", "X [m]"].map(headerUnit)).toEqual(["other", "other", "other", "other", "other"]);
    expect(["X", "Y-Koordinate", "xpos", "X Position"].map(headerUnit)).toEqual([null, null, null, null]);
  });

  it("nur mit beiden Spalten, Ringwertung, mm und Durchmesser", () => {
    const h = ["Name", "Nr", "Wert", "X", "Y"];
    expect(positionState(h, M, "RINGS_INT", 45.5)).toBe("ready");
    expect(positionState(h, M, "RINGS_INT", null)).toBe("needsDiameter");
    expect(positionState(h, M, "RINGS_INT", 1)).toBe("needsDiameter");
    expect(positionState(h, M, "HITS", 45.5)).toBe("mode");
    expect(positionState(["Name", "Nr", "Wert", "X in", "Y in"], M, "RINGS_INT", 45.5)).toBe("unit");
    expect(positionState(h, ["name", "shotNo", "shotValue", "x", "ignore"], "RINGS_INT", 45.5)).toBe("incomplete");
    expect(positionState(h, ["name", "shotNo", "shotValue", "ignore", "ignore"], "RINGS_INT", 45.5)).toBe("none");
  });

  it("rechnet Millimeter um und prüft gegen den Wert", () => {
    expect(hitFromMm(22.75, 0, 45.5)).toEqual([1, 0]);
    expect(hitFromMm(100, 0, 45.5)).toBeNull();
    expect(hitFromMm(null, 0, 45.5)).toBeNull();
    expect(hitFitsValue([0, 0], 10, 10)).toBe(true);
    expect(hitFitsValue([0.5, 0], 10, 10)).toBe(false);
    expect(diameterFits([])).toBe(true);
    expect(diameterFits([true, true, false])).toBe(false);
  });

  it("übernimmt parallel zu den Schüssen, wenn der Durchmesser angegeben ist", () => {
    const p = plan(FILE, 45.5);
    expect(p.positions).toBe("ready");
    const st = p.participants[0]!.evaluation.stages[0]!;
    expect(st.shots).toEqual([10, 9, 8]);
    expect(st.hits).toEqual([[0, 0], [0.1275, 0], [0, -0.2198]]);
    expect(p.participants[0]!.evaluation.warnings).toEqual([]);
  });

  it("ohne Durchmesser oder mit falschem Durchmesser: keine Lage, mit Begründung", () => {
    const none = plan(FILE, null);
    expect(none.positions).toBe("needsDiameter");
    expect(none.participants[0]!.evaluation.stages[0]).not.toHaveProperty("hits");
    const wrong = plan(FILE, 10);
    expect(wrong.participants[0]!.evaluation.stages[0]).not.toHaveProperty("hits");
    expect(wrong.participants[0]!.evaluation.warnings).toContain("Trefferlage nicht übernommen: Koordinaten passen nicht zum Scheibendurchmesser");
    expect(wrong.participants[0]!.errors).toEqual([]);
  });

  it("einzelner Schuss ohne Koordinaten bleibt ohne Lage", () => {
    const p = plan("Name;Schuss;Wert;X;Y\nA B;1;10;0;0\nA B;2;0;;\nA B;3;8;0;-5", 45.5);
    expect(p.participants[0]!.evaluation.stages[0]!.hits).toEqual([[0, 0], null, [0, -0.2198]]);
    expect(p.participants[0]!.evaluation.warnings).toEqual(["Trefferlage fehlt oder liegt neben der Scheibe bei 1 Schuss"]);
  });
});
