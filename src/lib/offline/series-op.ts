/**
 * Ausstehende Speicherung einer Serie (reine Logik): Ausgangsstand über mehrere Eingaben hinweg,
 * Bestätigung und Konflikt. Gilt für die Outbox und für die Direkt-Speicherung ohne IndexedDB.
 */
import { sameShots, sameStage, type StoredStage } from "@/modules/scores/save-decision";

/** Höchstzahl gemerkter unbestätigter Zwischenstände (der Server nimmt 50). */
const MAX_SENT = 40;

export type SeriesPending = {
  shots: number[];
  /** Serverstand vor der ersten unbestätigten Änderung; fehlt bei Einträgen älterer Versionen */
  origin?: StoredStage;
  sent?: number[][];
  sentOnce?: boolean;
};

/**
 * Neue Eingabe auf eine evtl. noch ausstehende setzen. Ohne ausstehende Eingabe ist der Stand, den der
 * Benutzer vor dem Tippen gesehen hat (`seen`), der Ausgangsstand.
 */
export function nextPending(previous: SeriesPending | null | undefined, seen: StoredStage): { origin?: StoredStage; sent?: number[][] } {
  if (!previous) return { origin: seen };
  if (!previous.origin) return {};
  const sent = previous.sentOnce ? [...(previous.sent ?? []), previous.shots].slice(-MAX_SENT) : previous.sent;
  return { origin: previous.origin, ...(sent?.length ? { sent } : {}) };
}

/** Frühere Eingabe bestätigt, während schon eine neue wartet: der bestätigte Stand ist ihr Ausgangsstand. */
export function rebasePending<T extends SeriesPending>(newer: T, stored: StoredStage): T {
  return newer.origin ? { ...newer, origin: stored, sent: undefined } : newer;
}

/** Vom Server nicht übernommen und dort steht etwas anderes: wie ein Konflikt behandeln. */
export function ignoredConflict(result: { ignored?: boolean; current?: StoredStage }, mine: StoredStage): StoredStage | null {
  if (!result.ignored || !result.current) return null;
  const same = mine.hits ? sameStage(result.current, mine) : sameShots(result.current.shots, mine.shots);
  return same ? null : result.current;
}
