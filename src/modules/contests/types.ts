import { z } from "zod";

export const CONTEST_KINDS = ["TEAM", "CUP"] as const;
export type ContestKind = (typeof CONTEST_KINDS)[number];
export const MAX_TEAMS = 60;
export const MAX_TEAM_MEMBERS = 20;

const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const day = z.string({ error: "club.contest.v.dates" }).refine(isDay, "club.contest.v.dates");
const blank = (v: unknown) => (v === null || (typeof v === "string" && v.trim() === "") ? null : v);
const id = z.string().min(1).max(40);

/** Meldungen sind Schlüssel im Wörterbuch «club». */
export const contestSchema = z
  .object({
    name: z.string().trim().min(2, "club.contest.v.name").max(120, "club.contest.v.name"),
    kind: z.enum(CONTEST_KINDS, "club.contest.v.form"),
    programId: id,
    startsOn: day,
    endsOn: day,
    pick: z.enum(["BEST", "FIRST"], "club.contest.v.form"),
    officialOnly: z.boolean(),
    thirdPlace: z.boolean(),
    countBest: z.preprocess(blank, z.coerce.number().int("club.contest.v.countBest").min(1, "club.contest.v.countBest").max(MAX_TEAM_MEMBERS, "club.contest.v.countBest").nullable()),
    rulesText: z.preprocess(blank, z.string().trim().max(5000, "club.contest.v.rules").nullable()),
  })
  .refine((v) => v.startsOn <= v.endsOn, { message: "club.contest.v.order", path: ["endsOn"] });
export type ContestInput = z.infer<typeof contestSchema>;

export const teamsSchema = z
  .array(z.object({ name: z.string().trim().min(1, "club.contest.v.teamName").max(80, "club.contest.v.teamName"), userIds: z.array(id).max(MAX_TEAM_MEMBERS, "club.contest.v.teamSize") }))
  .max(MAX_TEAMS, "club.contest.v.teams");

export const drawSchema = z.object({
  userIds: z.array(id).max(64, "club.contest.v.entriesMax"),
  guests: z.array(z.string().trim().min(2, "club.contest.v.guest").max(80, "club.contest.v.guest")).max(64, "club.contest.v.entriesMax"),
  mode: z.enum(["RANDOM", "STRENGTH"]),
});

export const roundsSchema = z.array(z.object({ round: z.number().int().min(1).max(6), from: day, to: day })).min(1).max(6);

const score = z.number({ error: "club.contest.v.score" }).min(0, "club.contest.v.score").max(100000, "club.contest.v.score").nullable();
export const duelSchema = z.object({ round: z.number().int().min(1).max(6), position: z.number().int().min(0).max(31), aScore: score, bScore: score, winner: z.enum(["A", "B"]).nullable() });

/** Runden müssen aufeinander folgen; sonst zählt dasselbe Resultat in zwei Runden. */
export function roundsInOrder(r: Array<{ round: number; from: string; to: string }>) {
  const s = [...r].sort((a, b) => a.round - b.round);
  return s.every((x, i) => x.round === i + 1 && x.from <= x.to && (i === 0 || x.from > s[i - 1]!.to));
}
