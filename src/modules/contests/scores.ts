/** Welches Resultat zählt? Rein, ohne DB. Ein Resultat pro Durchgang, `at` = Zeitpunkt. */
export type ContestScore = { userId: string; day: string; at: number; score: number; matchId: string };
export type Pick = "BEST" | "FIRST";

/** Zählendes Resultat einer Person im Zeitraum (inkl. Randtage): bestes oder erstes. */
export function pickScore(scores: readonly ContestScore[], userId: string, from: string, to: string, pick: string): ContestScore | null {
  const mine = scores.filter((s) => s.userId === userId && s.day >= from && s.day <= to);
  if (!mine.length) return null;
  return [...mine].sort((a, b) => (pick === "FIRST" ? a.at - b.at || a.matchId.localeCompare(b.matchId) : b.score - a.score || a.at - b.at))[0]!;
}
