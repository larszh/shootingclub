/**
 * Speichern einer Serie: Was tun, wenn inzwischen jemand anders dieselbe Serie geändert hat?
 * Reine Logik ohne DB. Nie still überschreiben und nie still zusammenführen: zwei Personen können
 * denselben echten Schuss erfasst haben, nur ein Mensch kann das entscheiden.
 */
import { fitHits, type Hits } from "./hits";

/** Gespeicherter Stand einer Serie. */
export type StoredStage = { shots: number[]; hits: Hits | null };

/** Meldung bei Konflikt (sprachneutral Deutsch, Übersetzung in ui/labels.ts). */
export const STAGE_CONFLICT_MSG = "Auf einem anderen Gerät wurde diese Serie geändert.";

export function sameShots(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function sameStage(a: StoredStage, b: StoredStage): boolean {
  return sameShots(a.shots, b.shots) && JSON.stringify(fitHits(a.hits, a.shots.length)) === JSON.stringify(fitHits(b.hits, b.shots.length));
}

export type SaveDecision =
  /** Keine Angabe zum Ausgangsstand (ältere App): bisheriges Verhalten, der Zeitstempel entscheidet */
  | "legacy"
  /** Ausgangsstand stimmt: speichern, unabhängig von der Gerätezeit */
  | "apply"
  /** Genau das ist schon gespeichert (Wiederholung nach verlorener Antwort) */
  | "same"
  | "conflict";

/**
 * `base` = Serverstand, auf dem die Eingabe aufbaut. `sent` = eigene Zwischenstände, die schon
 * abgeschickt, aber nie bestätigt wurden: steht einer davon auf dem Server, war es die eigene Eingabe.
 * `next.hits` undefined = keine Angabe zur Lage.
 */
export function decideSave(stored: StoredStage, next: { shots: number[]; hits: Hits | null | undefined }, base: readonly number[] | null | undefined, sent: ReadonlyArray<readonly number[]> = []): SaveDecision {
  if (!base) return "legacy";
  if (sameShots(stored.shots, base)) return "apply";
  if (sameShots(stored.shots, next.shots) && (next.hits === undefined || sameStage(stored, { shots: next.shots, hits: next.hits }))) return "same";
  return sent.some((s) => sameShots(stored.shots, s)) ? "apply" : "conflict";
}
