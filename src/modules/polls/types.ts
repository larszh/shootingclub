/**
 * Umfragen – Typen und reine Regeln (getestet in polls.test.ts). Ohne DB und ohne "server-only".
 */
import { z } from "zod";
import { roleAtLeast, type TenantRole } from "@/lib/permissions";
import { zurichToUtc } from "@/lib/time";

export const POLL_KINDS = ["CHOICE", "DATE"] as const;
export type PollKind = (typeof POLL_KINDS)[number];
export const POLL_RESULTS = ["ALWAYS", "AFTER_VOTE", "AFTER_CLOSE"] as const;
export type PollResults = (typeof POLL_RESULTS)[number];
export const POLL_AUDIENCES = ["MEMBER", "TRAINER", "ADMIN"] as const;
export type PollAudience = (typeof POLL_AUDIENCES)[number];
export const VOTE_VALUES = ["YES", "MAYBE", "NO"] as const;
export type VoteValue = (typeof VOTE_VALUES)[number];

export const MAX_OPTIONS = 20;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const isRealDay = (d: string) => DAY.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

/** Meldungen sind Schlüssel im Wörterbuch «club». */
export const pollMetaSchema = z.object({
  title: z.string().trim().min(3, "club.poll.v.title").max(150, "club.poll.v.titleMax"),
  description: z.preprocess(blank, z.string().trim().max(2000, "club.poll.v.description").optional()),
  results: z.enum(POLL_RESULTS, "club.poll.v.form"),
  audience: z.enum(POLL_AUDIENCES, "club.poll.v.form"),
  closesDate: z.preprocess(blank, z.string().refine(isRealDay, "club.poll.v.closes").optional()),
  closesTime: z.preprocess(blank, z.string().regex(TIME, "club.poll.v.closes").optional()),
});
export const pollCreateSchema = pollMetaSchema.extend({
  kind: z.enum(POLL_KINDS, "club.poll.v.form"),
  multiple: z.boolean(),
  anonymous: z.boolean(),
  notify: z.boolean(),
});

/** Ende: ohne Uhrzeit bis zum Ende des Tages. */
export function closesAtOf(date: string | undefined, time: string | undefined): Date | null {
  return date ? zurichToUtc(date, time ?? "23:59") : null;
}

export type OptionInput = { label: string; startsAt: Date | null; allDay: boolean };
export type OptionsResult = { ok: true; options: OptionInput[] } | { ok: false; error: string };

/** Antworten einer Auswahl: leere Zeilen weg, Doppelte (ohne Gross/Klein) nicht erlaubt. */
export function parseChoiceOptions(raw: string[], min = 2): OptionsResult {
  const labels = raw.map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean);
  if (labels.length < min) return { ok: false, error: "club.poll.v.options" };
  if (labels.length > MAX_OPTIONS) return { ok: false, error: "club.poll.v.optionsMax" };
  if (labels.some((l) => l.length > 120)) return { ok: false, error: "club.poll.v.optionLong" };
  if (new Set(labels.map((l) => l.toLocaleLowerCase("de-CH"))).size !== labels.length) return { ok: false, error: "club.poll.v.optionsSame" };
  return { ok: true, options: labels.map((label) => ({ label, startsAt: null, allDay: false })) };
}

/** Terminvorschläge: Tag und freiwillige Uhrzeit, sortiert, ohne Doppelte. */
export function parseDateOptions(dates: string[], times: string[], min = 2): OptionsResult {
  const rows = dates.map((d, i) => ({ d: d.trim(), t: (times[i] ?? "").trim() })).filter((r) => r.d);
  if (rows.length < min) return { ok: false, error: "club.poll.v.dates" };
  if (rows.length > MAX_OPTIONS) return { ok: false, error: "club.poll.v.optionsMax" };
  if (rows.some((r) => !isRealDay(r.d) || (r.t !== "" && !TIME.test(r.t)))) return { ok: false, error: "club.poll.v.dateInvalid" };
  const keys = rows.map((r) => `${r.d} ${r.t}`.trim());
  if (new Set(keys).size !== keys.length) return { ok: false, error: "club.poll.v.optionsSame" };
  return {
    ok: true,
    options: rows
      .map((r) => ({ label: `${r.d}${r.t ? ` ${r.t}` : ""}`, startsAt: zurichToUtc(r.d, r.t || "00:00"), allDay: !r.t }))
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
  };
}

export function isPollClosed(p: { closesAt: Date | null; closedAt: Date | null }, now: Date) {
  return !!p.closedAt || (!!p.closesAt && p.closesAt.getTime() <= now.getTime());
}

/** Rollen, die mitmachen dürfen (Mindestrolle nach oben). */
export function audienceRoles(audience: string): TenantRole[] {
  const min = (POLL_AUDIENCES as readonly string[]).includes(audience) ? (audience as TenantRole) : "ADMIN";
  return (["OWNER", "ADMIN", "TRAINER", "MEMBER"] as TenantRole[]).filter((r) => roleAtLeast(r, min));
}

/** Verantwortliche sehen Resultate immer; alle anderen je nach Einstellung. */
export function canSeeResults(results: string, s: { voted: boolean; closed: boolean; manager: boolean }) {
  if (s.manager || s.closed || results === "ALWAYS") return true;
  return results === "AFTER_VOTE" && s.voted;
}

export type Answer = { optionId: string; value: VoteValue };

/**
 * Stimmabgabe prüfen. CHOICE: nur YES, ohne `multiple` genau eine; leer = Stimme zurückziehen.
 * DATE: pro Termin ein Wert, fehlende gelten als nicht beantwortet; mindestens einer nötig (oder leer = zurückziehen).
 */
export function checkAnswers(p: { kind: string; multiple: boolean; optionIds: string[] }, raw: Array<{ optionId: string; value: string }>): { ok: true; answers: Answer[] } | { ok: false; error: string } {
  const known = new Set(p.optionIds);
  const seen = new Set<string>();
  const answers: Answer[] = [];
  for (const a of raw) {
    if (!known.has(a.optionId) || seen.has(a.optionId) || !(VOTE_VALUES as readonly string[]).includes(a.value)) return { ok: false, error: "club.poll.v.form" };
    if (p.kind === "CHOICE" && a.value !== "YES") return { ok: false, error: "club.poll.v.form" };
    seen.add(a.optionId);
    answers.push({ optionId: a.optionId, value: a.value as VoteValue });
  }
  if (p.kind === "CHOICE" && !p.multiple && answers.length > 1) return { ok: false, error: "club.poll.v.onlyOne" };
  return { ok: true, answers };
}

export type OptionTally = { yes: number; maybe: number; no: number; score: number };

/** Punkte eines Termins: Ja zählt doppelt, Vielleicht einfach. */
export function tally(votes: Array<{ value: string }>): OptionTally {
  const yes = votes.filter((v) => v.value === "YES").length;
  const maybe = votes.filter((v) => v.value === "MAYBE").length;
  const no = votes.filter((v) => v.value === "NO").length;
  return { yes, maybe, no, score: yes * 2 + maybe };
}

/** Führende Antworten (bei Gleichstand mehrere, ohne Stimmen keine). */
export function leaders<T extends { id: string; tally: OptionTally }>(options: T[], kind: string): Set<string> {
  const val = (o: T) => (kind === "DATE" ? o.tally.score : o.tally.yes);
  const max = Math.max(0, ...options.map(val));
  return new Set(max > 0 ? options.filter((o) => val(o) === max).map((o) => o.id) : []);
}
