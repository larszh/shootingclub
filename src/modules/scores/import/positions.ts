/**
 * Trefferlage (X/Y) aus einem Resultat-Export. Übernommen wird nur, was eindeutig ist: Ringwertung,
 * beide Spalten zugeordnet, Angaben in Millimetern und ein vom Benutzer eingegebener Durchmesser der
 * Wertungsfläche. Zusätzlich müssen die Lagen zu den Schusswerten passen. Sonst werden sie verworfen
 * und der Benutzer erfährt den Grund. Rein, ohne Datenbank (Browser-Vorschau und Übernahme gleich).
 */
import { normalizeHeader } from "../../members/import";
import { HIT_LIMIT, normalizeHit, ringValue, supportsHits, type Hit } from "../hits";
import type { ScoreField } from "./parse";

export const DIAMETER_MIN_MM = 5;
export const DIAMETER_MAX_MM = 5000;

/** Durchmesser der Wertungsfläche (äusserer Rand von Ring 1) in mm, zur bewussten Auswahl. */
export const DIAMETER_EXAMPLES = [
  { key: "airRifle", mm: 45.5 },
  { key: "airPistol", mm: 155.5 },
  { key: "rifle50", mm: 154.4 },
  { key: "pistol", mm: 500 },
  { key: "rifle300", mm: 1000 },
] as const;

/**
 * none = keine X/Y-Spalten, incomplete = nur eine der beiden, mode = keine Ringwertung,
 * unit = andere Einheit als mm, needsDiameter = Durchmesser fehlt, ready = wird übernommen.
 */
export type PositionState = "none" | "incomplete" | "mode" | "unit" | "needsDiameter" | "ready";

/** Einheit laut Spaltenname: «mm», «other» (Zoll, MOA, cm …) oder null (keine Angabe). */
export function headerUnit(header: string): "mm" | "other" | null {
  const h = normalizeHeader(header);
  if (/(mm|millimeter|millimetre|millimetres|millimetri)$/.test(h)) return "mm";
  if (/(in|inch|inches|zoll|pouces|pollici|moa|mil|mrad|cm|px|pixel)$/.test(h) || /^[xy]m$/.test(h)) return "other";
  return null;
}

export function validDiameter(mm: number | null | undefined): mm is number {
  return typeof mm === "number" && Number.isFinite(mm) && mm >= DIAMETER_MIN_MM && mm <= DIAMETER_MAX_MM;
}

export function positionState(headers: readonly string[], mapping: readonly ScoreField[], scoringMode: string | null, diameterMm: number | null | undefined): PositionState {
  const x = mapping.indexOf("x");
  const y = mapping.indexOf("y");
  if (x < 0 && y < 0) return "none";
  if (x < 0 || y < 0) return "incomplete";
  if (headerUnit(headers[x] ?? "") === "other" || headerUnit(headers[y] ?? "") === "other") return "unit";
  if (scoringMode !== null && !supportsHits(scoringMode)) return "mode";
  return validDiameter(diameterMm) ? "ready" : "needsDiameter";
}

/** Millimeter ab Scheibenmitte → normierte Lage; ohne Angabe oder weit neben der Scheibe null. */
export function hitFromMm(x: number | null, y: number | null, diameterMm: number): Hit | null {
  if (x === null || y === null) return null;
  const nx = x / (diameterMm / 2);
  const ny = y / (diameterMm / 2);
  return Math.abs(nx) > HIT_LIMIT || Math.abs(ny) > HIT_LIMIT ? null : normalizeHit(nx, ny);
}

/**
 * Passt der Schusswert zur Lage? Anzeigen werten den Schussrand, die Lage ist die Schussmitte:
 * rund ein Ring Unterschied ist normal.
 */
export function hitFitsValue(hit: Hit, value: number, maxPerShot: number): boolean {
  const decimal = !Number.isInteger(value);
  return Math.abs(ringValue(hit, maxPerShot, decimal) - value) <= (decimal ? 1.2 : 1);
}

/** Durchmesser unglaubwürdig, wenn mehr als jeder zehnte Schuss nicht passt. */
export function diameterFits(checks: readonly boolean[]): boolean {
  return checks.filter((ok) => !ok).length * 10 <= checks.length;
}
