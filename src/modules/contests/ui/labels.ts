import { isThirdPlaceDuel } from "../bracket";

/** Name der Runde eines Duells; das zweite Duell der letzten Runde geht um Platz 3. */
export const duelKey = (d: { round: number; position: number }, total: number) => (isThirdPlaceDuel(d, total) ? "club.contest.round.third" : roundKey(d.round, total));

/** Name einer Cup-Runde: Final, Halbfinal, Viertelfinal, sonst «Runde n». */
export function roundKey(round: number, total: number) {
  const left = total - round;
  return left === 0 ? "club.contest.round.final" : left === 1 ? "club.contest.round.semi" : left === 2 ? "club.contest.round.quarter" : "club.contest.round.n";
}
