/**
 * Laufende Aktualisierung eines offenen Durchgangs mit mehreren Teilnehmern (reine Logik, Client und Server).
 * Der Browser fragt alle paar Sekunden nach dem Stand; übernommen werden nur Serien ohne eigene,
 * noch nicht bestätigte Eingaben.
 */
import { cellKey } from "@/lib/offline/types";
import type { Hits } from "./hits";

export type LiveParticipant = { id: string; results: Array<{ stageIndex: number; shots: number[]; hits?: Hits | null; total: number }> };

export type LiveMatchResponse =
  | { changed: false; version: string }
  | {
      changed: true;
      version: string;
      /** Kennung von allem, was die Seite serverseitig zeigt (Status, Bestätigungen, Zuordnung) */
      pageKey: string;
      generatedAt: string;
      status: string;
      participants: LiveParticipant[];
    };

/** Angaben, die nicht im Eingabefeld selbst nachgeführt werden: ändern sie sich, lädt die Seite neu. */
export function livePageKey(m: {
  status: string;
  participants: ReadonlyArray<{ id: string; userId: string | null; isOfficial: boolean; attempt: number | null; passed: boolean | null; weaponCategory: string | null }>;
}): string {
  const rows = m.participants.map((p) => [p.id, p.userId ?? "", p.isOfficial ? 1 : 0, p.attempt ?? "", p.passed === null ? "" : p.passed ? 1 : 0, p.weaponCategory ?? ""].join(":")).sort();
  return [m.status, ...rows].join("|");
}

export type LiveCells = { shots: Record<string, number[][]>; hits: Record<string, Array<Hits | null>> };

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Serverstand übernehmen. `isLocal(cell)` = Serie hat eine eigene Eingabe, die in dieser Antwort noch
 * fehlen kann: sie bleibt unverändert. `skipped` = dort weicht der Server ab, also später nochmals fragen.
 * Ohne Änderung kommen dieselben Objekte zurück (kein unnötiges Neuzeichnen).
 */
export function mergeLive(local: LiveCells, incoming: readonly LiveParticipant[], stageCount: number, isLocal: (cell: string) => boolean): LiveCells & { changed: boolean; skipped: boolean } {
  let shots = local.shots;
  let hits = local.hits;
  let changed = false;
  let skipped = false;
  for (const p of incoming) {
    if (!local.shots[p.id]) continue;
    for (let i = 0; i < stageCount; i++) {
      const r = p.results.find((x) => x.stageIndex === i);
      const nextShots = r?.shots ?? [];
      const nextHits = r?.hits ?? null;
      const curShots = local.shots[p.id]![i] ?? [];
      const curHits = local.hits[p.id]?.[i] ?? null;
      const known = curHits?.some((h) => h !== null) ? curHits : null;
      if (same(curShots, nextShots) && same(known, nextHits)) continue;
      if (isLocal(cellKey(p.id, i))) {
        skipped = true;
        continue;
      }
      if (shots === local.shots) shots = { ...shots };
      if (hits === local.hits) hits = { ...hits };
      shots[p.id] = Array.from({ length: stageCount }, (_, k) => (k === i ? nextShots : (shots[p.id]?.[k] ?? [])));
      hits[p.id] = Array.from({ length: stageCount }, (_, k) => (k === i ? nextHits : (hits[p.id]?.[k] ?? null)));
      changed = true;
    }
  }
  return { shots, hits, changed, skipped };
}
