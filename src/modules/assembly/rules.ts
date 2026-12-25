/** Versammlungen: Regeln für Stimmrecht und Mehrheiten. Reine Funktionen, ohne DB. */

export const ITEM_KINDS = ["INFO", "VOTE", "ELECTION"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
/**
 * PRESENT: mehr als die Hälfte der anwesenden Stimmberechtigten. Gilt nach Art. 66 Abs. 2 ZGB, wenn die Statuten nichts anderes sagen.
 * CAST: mehr Ja als Nein, Enthaltungen zählen nicht.
 * TWO_THIRDS: zwei Drittel der Anwesenden, oft für Statutenänderungen.
 */
export const MAJORITIES = ["PRESENT", "CAST", "TWO_THIRDS"] as const;
export type Majority = (typeof MAJORITIES)[number];
export type VoteResult = "ACCEPTED" | "REJECTED";

const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => (list as readonly unknown[]).includes(v) ? (v as T) : fallback;
export const asKind = (v: unknown) => oneOf(ITEM_KINDS, v, "INFO");
export const asMajority = (v: unknown) => oneOf(MAJORITIES, v, "PRESENT");
export const asResult = (v: unknown): VoteResult | null => (v === "ACCEPTED" || v === "REJECTED" ? v : null);

/** So viele Ja braucht es; null, wenn es nur auf das Verhältnis Ja zu Nein ankommt. */
export function neededVotes(majority: Majority, present: number): number | null {
  if (majority === "CAST") return null;
  return majority === "TWO_THIRDS" ? Math.ceil((present * 2) / 3) : Math.floor(present / 2) + 1;
}

export type Count = { yes: number; no: number; abstain: number };

/** Ergebnis aus den Zahlen. TIE = Stimmengleichheit: ob der Vorsitz entscheidet, steht in den Statuten. */
export function tally(majority: Majority, c: Count, present: number): VoteResult | "TIE" {
  if (c.yes === c.no && c.yes > 0) return "TIE";
  const needed = neededVotes(majority, present);
  if (needed === null) return c.yes > c.no ? "ACCEPTED" : "REJECTED";
  return present > 0 && c.yes >= needed ? "ACCEPTED" : "REJECTED";
}

/** Mehr abgegebene Stimmen als Stimmberechtigte im Saal: verzählt oder Präsenz nicht nachgeführt. */
export const tooManyVotes = (c: Count, present: number) => c.yes + c.no + c.abstain > present;

export function parseVotingStatuses(raw: string): string[] {
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

export type AttendeeRow = { state: string; canVote: boolean };
export function attendanceTotals(rows: AttendeeRow[]) {
  const present = rows.filter((r) => r.state === "PRESENT");
  return { present: present.length, voters: present.filter((r) => r.canVote).length, excused: rows.length - present.length };
}

/** Übliche Traktanden einer Generalversammlung (Schlüssel im Wörterbuch `club.gv.tpl.*`). */
export const TEMPLATE: Array<{ key: string; kind: ItemKind }> = [
  { key: "welcome", kind: "INFO" },
  { key: "counters", kind: "ELECTION" },
  { key: "lastMinutes", kind: "VOTE" },
  { key: "members", kind: "INFO" },
  { key: "reports", kind: "INFO" },
  { key: "accounts", kind: "VOTE" },
  { key: "discharge", kind: "VOTE" },
  { key: "budget", kind: "VOTE" },
  { key: "elections", kind: "ELECTION" },
  { key: "programme", kind: "INFO" },
  { key: "motions", kind: "INFO" },
  { key: "honours", kind: "INFO" },
  { key: "misc", kind: "INFO" },
];
