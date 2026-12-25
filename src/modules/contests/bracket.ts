/**
 * Cup im K.-o.-System. Rein (getestet in contests.test.ts).
 *
 * Gespeichert sind nur die Paarungen der ersten Runde und Eingriffe von Hand. Alles andere (Sieger,
 * nächste Runden) wird aus den Resultaten gerechnet. Nachgetragene Resultate wirken so von selbst.
 */
import { addDays } from "../../lib/time";

export const MIN_ENTRIES = 2;
export const MAX_ENTRIES = 64;

export function bracketSize(n: number) {
  let size = 2;
  while (size < n) size *= 2;
  return size;
}
export const roundCount = (entries: number) => Math.log2(bracketSize(entries));

/** Reihenfolge der Setzplätze, damit sich die Stärksten erst spät treffen: 8 → 1,8,4,5,2,7,3,6. */
export function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const sum = order.length * 2 + 1;
    order = order.flatMap((s) => [s, sum - s]);
  }
  return order;
}

export type StoredDuel = { round: number; position: number; aEntryId: string | null; bEntryId: string | null; aScore: number | null; bScore: number | null; winner: string | null };

/** Erste Runde aus der Setzliste. Fehlen Teilnehmende bis zur Zweierpotenz, haben die Bestgesetzten ein Freilos. */
export function firstRound(entryIdsBySeed: string[]): Array<{ position: number; aEntryId: string; bEntryId: string | null }> {
  const order = seedOrder(bracketSize(entryIdsBySeed.length));
  const duels: Array<{ position: number; aEntryId: string; bEntryId: string | null }> = [];
  for (let i = 0; i < order.length; i += 2) {
    const a = entryIdsBySeed[order[i]! - 1] ?? null;
    const b = entryIdsBySeed[order[i + 1]! - 1] ?? null;
    duels.push({ position: i / 2, aEntryId: (a ?? b)!, bEntryId: a ? b : null });
  }
  return duels;
}

export type RoundWindow = { round: number; from: string; to: string };

/** Zeitraum gleichmässig auf die Runden verteilen (jede mindestens ein Tag; reicht es nicht, überlappen sie am Schluss). */
export function splitRounds(from: string, to: string, rounds: number): RoundWindow[] {
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  return Array.from({ length: rounds }, (_, i) => {
    const start = Math.min(days - 1, Math.floor((i * days) / rounds));
    const end = Math.max(start, Math.min(days - 1, Math.floor(((i + 1) * days) / rounds) - 1));
    return { round: i + 1, from: addDays(from, start), to: addDays(from, end) };
  });
}

export type DuelSide = { entryId: string; score: number | null; manual: boolean };
/**
 * bye = Freilos, waiting = Gegner steht noch nicht fest, open = Runde läuft, tie = Gleichstand,
 * missing = Runde vorbei und niemand hat geschossen (beides muss der Verein entscheiden), done = entschieden.
 */
export type DuelState = "bye" | "waiting" | "open" | "tie" | "missing" | "done";
export type ResolvedDuel = { round: number; position: number; a: DuelSide | null; b: DuelSide | null; winner: "A" | "B" | null; state: DuelState; decidedByHand: boolean };

export type ResolveInput = {
  entryCount: number;
  duels: StoredDuel[];
  windows: RoundWindow[];
  /** Resultat aus der App im Zeitraum der Runde (null = noch nichts geschossen) */
  score: (entryId: string, round: number) => number | null;
  /** heutiger Schweizer Kalendertag */
  today: string;
  /** Beim ersten Resultat steht das Duell fest, sobald beide geschossen haben. */
  pick: string;
  /** Verlierer der Halbfinals schiessen um Platz 3: zweites Duell der letzten Runde, im selben Zeitraum wie der Final. */
  thirdPlace?: boolean;
};

/** Position des Duells um Platz 3 in der letzten Runde (0 = Final). */
export const THIRD_PLACE_POSITION = 1;
export const isThirdPlaceDuel = (d: { round: number; position: number }, rounds: number) => d.round === rounds && d.position === THIRD_PLACE_POSITION;

const winnerOf = (d: ResolvedDuel | undefined) => (d?.winner ? (d.winner === "A" ? d.a : d.b)!.entryId : null);
const loserOf = (d: ResolvedDuel | undefined) => (d?.winner ? ((d.winner === "A" ? d.b : d.a)?.entryId ?? null) : null);

export function resolveBracket(i: ResolveInput): ResolvedDuel[][] {
  const rounds = roundCount(i.entryCount);
  const stored = new Map(i.duels.map((d) => [`${d.round}:${d.position}`, d]));
  const out: ResolvedDuel[][] = [];
  for (let round = 1; round <= rounds; round++) {
    const win = i.windows.find((w) => w.round === round);
    const over = !!win && win.to < i.today;
    const list: ResolvedDuel[] = [];
    const third = !!i.thirdPlace && rounds >= 2 && round === rounds;
    for (let position = 0; position < 2 ** (rounds - round) + (third ? 1 : 0); position++) {
      const s = stored.get(`${round}:${position}`);
      const prev = out[round - 2];
      const isThird = third && position === THIRD_PLACE_POSITION;
      const from = (p: number) => (isThird ? loserOf(prev?.[p]) : winnerOf(prev?.[p]));
      const first = isThird ? 0 : position * 2;
      const aId = round === 1 ? (s?.aEntryId ?? null) : from(first);
      const bId = round === 1 ? (s?.bEntryId ?? null) : from(first + 1);
      const duel = (a: DuelSide | null, b: DuelSide | null, winner: "A" | "B" | null, state: DuelState, decidedByHand = false): ResolvedDuel => ({ round, position, a, b, winner, state, decidedByHand });
      if (round === 1 && aId && !bId) {
        list.push(duel({ entryId: aId, score: null, manual: false }, null, "A", "bye"));
        continue;
      }
      // Drei Teilnehmende: Ein Halbfinal ist ein Freilos und hat keinen Verlierer, Platz 3 steht ohne Duell fest
      if (isThird && prev?.some((d) => d.state === "bye")) {
        const only = aId ?? bId;
        list.push(only ? duel({ entryId: only, score: null, manual: false }, null, "A", "bye") : duel(null, null, null, "waiting"));
        continue;
      }
      // Eingriffe gelten nur, solange dieselben zwei gegeneinander schiessen
      const own = s && s.aEntryId === aId && s.bEntryId === bId ? s : undefined;
      const side = (id: string | null, manual: number | null | undefined): DuelSide | null => (id ? { entryId: id, score: manual ?? i.score(id, round), manual: manual !== null && manual !== undefined } : null);
      const a = side(aId, own?.aScore);
      const b = side(bId, own?.bScore);
      if (!a || !b) {
        list.push(duel(a, b, null, "waiting"));
        continue;
      }
      if (own?.winner === "A" || own?.winner === "B") {
        list.push(duel(a, b, own.winner, "done", true));
        continue;
      }
      const both = a.score !== null && b.score !== null;
      const final = over || (both && ((a.manual && b.manual) || i.pick === "FIRST"));
      if (!final) list.push(duel(a, b, null, "open"));
      else if (a.score === null && b.score === null) list.push(duel(a, b, null, "missing"));
      else if (a.score === b.score) list.push(duel(a, b, null, "tie"));
      else list.push(duel(a, b, (a.score ?? -Infinity) > (b.score ?? -Infinity) ? "A" : "B", "done"));
    }
    out.push(list);
  }
  return out;
}

/** Sieger des Cups, sobald der Final entschieden ist. */
export function champion(rounds: ResolvedDuel[][]): string | null {
  return winnerOf(rounds[rounds.length - 1]?.[0]);
}

/** Plätze 1 bis 3, soweit entschieden. Platz 3 nur, wenn darum geschossen wird. */
export function podium(rounds: ResolvedDuel[][]): { first: string | null; second: string | null; third: string | null } {
  const [final, third] = rounds[rounds.length - 1] ?? [];
  return { first: winnerOf(final), second: loserOf(final), third: winnerOf(third) };
}

/** Nächstes offenes Duell einer Person (für «Dein Duell»); null, wenn ausgeschieden oder fertig. */
export function nextDuel(rounds: ResolvedDuel[][], entryId: string): ResolvedDuel | null {
  for (const r of rounds) for (const d of r) if (!d.winner && (d.a?.entryId === entryId || d.b?.entryId === entryId)) return d;
  return null;
}
