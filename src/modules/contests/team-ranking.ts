/**
 * Gruppenrangliste. Rein (getestet in contests.test.ts).
 * Pro Mitglied zählt ein Resultat (bestes oder erstes im Zeitraum), pro Gruppe die besten `countBest`
 * (sonst alle). Gleichstand: bestes Einzelresultat, danach das nächstbeste usw.; sonst gleicher Rang.
 */
import { pickScore, type ContestScore } from "./scores";

export type TeamInput = { id: string; name: string; members: Array<{ userId: string; name: string }> };
export type TeamStanding = {
  id: string; name: string; rank: number | null; total: number;
  members: Array<{ userId: string; name: string; score: number | null; matchId: string | null; counted: boolean }>;
  shot: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function rankTeams(teams: TeamInput[], scores: ContestScore[], cfg: { from: string; to: string; pick: string; countBest: number | null }): TeamStanding[] {
  const rows = teams.map((t) => {
    const members = t.members
      .map((m) => {
        const s = pickScore(scores, m.userId, cfg.from, cfg.to, cfg.pick);
        return { ...m, score: s?.score ?? null, matchId: s?.matchId ?? null, counted: false };
      })
      .sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) || a.name.localeCompare(b.name, "de-CH"));
    const shot = members.filter((m) => m.score !== null);
    shot.slice(0, cfg.countBest ?? shot.length).forEach((m) => (m.counted = true));
    const counted = members.filter((m) => m.counted).map((m) => m.score!);
    return { id: t.id, name: t.name, rank: null as number | null, total: round2(counted.reduce((a, b) => a + b, 0)), members, shot: shot.length, counted };
  });
  const cmp = (a: (typeof rows)[number], b: (typeof rows)[number]) => {
    if (a.total !== b.total) return b.total - a.total;
    for (let i = 0; i < Math.max(a.counted.length, b.counted.length); i++) {
      const d = (b.counted[i] ?? -Infinity) - (a.counted[i] ?? -Infinity);
      if (d) return d;
    }
    return 0;
  };
  // Gruppen ohne Resultat haben keinen Rang und stehen am Schluss
  const active = rows.filter((r) => r.shot > 0).sort((a, b) => cmp(a, b) || a.name.localeCompare(b.name, "de-CH"));
  active.forEach((r, i) => (r.rank = i > 0 && cmp(active[i - 1]!, r) === 0 ? active[i - 1]!.rank : i + 1));
  const idle = rows.filter((r) => r.shot === 0).sort((a, b) => a.name.localeCompare(b.name, "de-CH"));
  return [...active, ...idle].map(({ id, name, rank, total, members, shot }) => ({ id, name, rank, total, members, shot }));
}
