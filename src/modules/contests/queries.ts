import "server-only";
import { db } from "@/lib/db";
import { accessStatusWhere } from "@/lib/membership-access";
import { addDays, todayZurich, zurichParts, zurichToUtc } from "@/lib/time";
import { dayFromDb } from "@/modules/championship/queries";
import { resultScore } from "@/modules/championship/ranking";
import { podium, resolveBracket } from "./bracket";
import { pickScore, type ContestScore } from "./scores";
import { rankTeams } from "./team-ranking";

export async function listContests(tenantId: string, includeUnpublished: boolean) {
  const rows = await db.contest.findMany({
    where: { tenantId, ...(includeUnpublished ? {} : { isPublished: true }) },
    orderBy: [{ startsOn: "desc" }, { name: "asc" }],
    take: 200,
    select: { id: true, name: true, kind: true, startsOn: true, endsOn: true, isPublished: true, _count: { select: { teams: true, entries: true } } },
  });
  return rows.map((r) => ({ id: r.id, name: r.name, kind: r.kind, startsOn: dayFromDb(r.startsOn), endsOn: dayFromDb(r.endsOn), isPublished: r.isPublished, count: r.kind === "TEAM" ? r._count.teams : r._count.entries }));
}

export async function getContest(tenantId: string, id: string) {
  if (!id || id.length > 40) return null;
  const c = await db.contest.findFirst({
    where: { id, tenantId },
    include: {
      program: { select: { id: true, name: true, tenantId: true } },
      teams: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { members: { orderBy: { sortOrder: "asc" }, include: { user: { select: { id: true, name: true } } } } } },
      entries: { orderBy: { seed: "asc" }, include: { user: { select: { id: true, name: true } } } },
      rounds: { orderBy: { round: "asc" } },
      duels: true,
    },
  });
  if (!c || (c.program.tenantId && c.program.tenantId !== tenantId)) return null;
  return {
    id: c.id, name: c.name, kind: c.kind as "TEAM" | "CUP", programId: c.programId, programName: c.program.name, startsOn: dayFromDb(c.startsOn), endsOn: dayFromDb(c.endsOn),
    pick: c.pick, officialOnly: c.officialOnly, countBest: c.countBest, thirdPlace: c.thirdPlace, rulesText: c.rulesText, isPublished: c.isPublished,
    teams: c.teams.map((t) => ({ id: t.id, name: t.name, members: t.members.map((m) => ({ userId: m.userId, name: m.user.name })) })),
    entries: c.entries.map((e) => ({ id: e.id, userId: e.userId, name: e.user?.name ?? e.guestName ?? "–", guest: !e.userId, seed: e.seed })),
    rounds: c.rounds.map((r) => ({ round: r.round, from: dayFromDb(r.startsOn), to: dayFromDb(r.endsOn) })),
    duels: c.duels.map((d) => ({ round: d.round, position: d.position, aEntryId: d.aEntryId, bEntryId: d.bEntryId, aScore: d.aScore, bScore: d.bScore, winner: d.winner })),
  };
}
export type ContestView = NonNullable<Awaited<ReturnType<typeof getContest>>>;

/** Resultate dieser Personen im Programm und Zeitraum (nur abgeschlossene Durchgänge des Vereins). */
export async function loadContestScores(tenantId: string, q: { programId: string; officialOnly: boolean; from: string; to: string; userIds: string[] }): Promise<ContestScore[]> {
  if (!q.userIds.length) return [];
  const parts = await db.matchParticipant.findMany({
    where: {
      userId: { in: q.userIds }, ...(q.officialOnly ? { isOfficial: true } : {}),
      match: { tenantId, status: "FINISHED", programId: q.programId, date: { gte: zurichToUtc(q.from, "00:00"), lt: zurichToUtc(addDays(q.to, 1), "00:00") } },
    },
    select: { userId: true, total: true, results: { select: { total: true } }, match: { select: { id: true, date: true } } },
    take: 20_000,
  });
  return parts.flatMap((p) => {
    const score = resultScore({ total: p.total, stageTotals: p.results.map((r) => r.total) });
    return p.userId && score !== null ? [{ userId: p.userId, day: zurichParts(p.match.date).dateStr, at: p.match.date.getTime(), score, matchId: p.match.id }] : [];
  });
}

export async function loadTeamRanking(tenantId: string, c: ContestView) {
  const scores = await loadContestScores(tenantId, { programId: c.programId, officialOnly: c.officialOnly, from: c.startsOn, to: c.endsOn, userIds: c.teams.flatMap((t) => t.members.map((m) => m.userId)) });
  return rankTeams(c.teams, scores, { from: c.startsOn, to: c.endsOn, pick: c.pick, countBest: c.countBest });
}

/** Stand des Cups; null, solange nicht ausgelost ist. */
export async function loadBracket(tenantId: string, c: ContestView, today: string = todayZurich()) {
  if (!c.duels.length || !c.rounds.length || c.entries.length < 2) return null;
  const userOf = new Map(c.entries.map((e) => [e.id, e.userId]));
  const scores = await loadContestScores(tenantId, {
    programId: c.programId, officialOnly: c.officialOnly, from: c.rounds[0]!.from, to: c.rounds[c.rounds.length - 1]!.to, userIds: c.entries.flatMap((e) => (e.userId ? [e.userId] : [])),
  });
  const windows = new Map(c.rounds.map((r) => [r.round, r]));
  const rounds = resolveBracket({
    entryCount: c.entries.length, duels: c.duels, windows: c.rounds, today, pick: c.pick, thirdPlace: c.thirdPlace,
    score: (entryId, round) => {
      const user = userOf.get(entryId);
      const w = windows.get(round);
      return user && w ? (pickScore(scores, user, w.from, w.to, c.pick)?.score ?? null) : null;
    },
  });
  return { rounds, podium: podium(rounds) };
}

/** Mitglieder zur Auswahl; bereits Eingetragene bleiben wählbar, auch wenn sie ausgetreten sind. */
export async function selectableMembers(tenantId: string, keep: Array<{ userId: string; name: string }> = []) {
  const rows = await db.membership.findMany({ where: { tenantId, status: accessStatusWhere(), user: { deletedAt: null } }, select: { userId: true, user: { select: { name: true } } }, take: 5000 });
  const map = new Map(keep.map((k) => [k.userId, k.name]));
  for (const r of rows) map.set(r.userId, r.user.name);
  return [...map].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "de-CH"));
}
