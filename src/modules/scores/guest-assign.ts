/**
 * Resultate von Gästen nachträglich einem Mitglied zuordnen: reine Regeln (ohne DB, getestet).
 *
 * Beim Zuordnen bekommt der Teilnehmer eine userId, der Name des Gasts (guestName) bleibt stehen.
 * userId + guestName zusammen heisst also «zugeordneter Gast»; damit lässt sich die Zuordnung
 * jederzeit rückgängig machen. Anzeigen verwenden überall zuerst den Namen des Mitglieds.
 */

/** «shooting.common.guest» in allen Sprachen, fest hinterlegt: im Browser ist nur eine Sprache geladen (getestet). */
export const PLACEHOLDER_GUESTS = ["gast", "invité", "ospite", "guest"] as const;

/** Vergleichsform eines Gästenamens (Gross-/Kleinschreibung und Leerzeichen egal, Akzente zählen). */
export function guestNameKey(name: string | null | undefined): string {
  return (name ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Vorgabenamen («Gast», «Invité» …) stehen für beliebige Personen: nie gemeinsam zuordnen. */
export function isPlaceholderGuest(name: string | null | undefined): boolean {
  const key = guestNameKey(name);
  return !key || (PLACEHOLDER_GUESTS as readonly string[]).includes(key);
}

export type GuestCandidate = { id: string; matchId: string; isOfficial: boolean };
export type GuestSkipReason = "member" | "official" | "ambiguous";

/**
 * Welche Resultate lassen sich dem Mitglied zuordnen? Nicht möglich, wenn das Mitglied im Durchgang
 * schon vorkommt, wenn das Resultat amtlich bestätigt ist (ausser mit results.verify) oder wenn
 * mehrere der gewählten Resultate aus demselben Durchgang stammen.
 */
export function planGuestAssign<T extends GuestCandidate>(candidates: readonly T[], opts: { memberMatchIds: ReadonlySet<string>; canVerify: boolean }): { assign: T[]; skipped: Array<{ item: T; reason: GuestSkipReason }> } {
  const perMatch = new Map<string, number>();
  for (const c of candidates) perMatch.set(c.matchId, (perMatch.get(c.matchId) ?? 0) + 1);
  const assign: T[] = [];
  const skipped: Array<{ item: T; reason: GuestSkipReason }> = [];
  for (const item of candidates) {
    if (opts.memberMatchIds.has(item.matchId)) skipped.push({ item, reason: "member" });
    else if (item.isOfficial && !opts.canVerify) skipped.push({ item, reason: "official" });
    else if ((perMatch.get(item.matchId) ?? 0) > 1) skipped.push({ item, reason: "ambiguous" });
    else assign.push(item);
  }
  return { assign, skipped };
}

/** Gruppiert Resultate nach einem Schlüssel; Reihenfolge der ersten Nennung bleibt. */
export function groupBy<T>(rows: readonly T[], keyOf: (row: T) => string): Array<{ key: string; rows: T[] }> {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const key = keyOf(r);
    const list = map.get(key);
    if (list) list.push(r);
    else map.set(key, [r]);
  }
  return [...map.entries()].map(([key, list]) => ({ key, rows: list }));
}

/** Früheste und späteste Zeit einer nicht leeren Liste. */
export function dateSpan(dates: readonly Date[]): { from: Date; to: Date } | null {
  if (!dates.length) return null;
  const ms = dates.map((d) => d.getTime());
  return { from: new Date(ms.reduce((a, b) => Math.min(a, b))), to: new Date(ms.reduce((a, b) => Math.max(a, b))) };
}
