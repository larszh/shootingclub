/**
 * Warteliste – reine Regeln (getestet in waitlist.test.ts). Ohne DB, auch in Client-Komponenten nutzbar.
 *
 * Mitglieder (EventRsvp.status WAIT) und Personen ohne Konto (EventGuest.status WAITING) stehen in
 * derselben Liste, der Reihe nach. Wird Platz frei, rückt nach, wer als Erstes ganz hineinpasst:
 * Eine Gruppe, für die es nicht reicht, behält ihren Rang und blockiert die anderen nicht.
 */
export type WaitlistEntry = { key: string; persons: number; since: Date };

/** Nach Wartezeit sortiert; bei gleicher Zeit entscheidet der Schlüssel, damit alle dieselbe Reihenfolge sehen. */
export function sortWaitlist<T extends WaitlistEntry>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => a.since.getTime() - b.since.getTime() || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** Wer rückt nach? `free` = freie Plätze (null = unbegrenzt). */
export function pickFromWaitlist<T extends WaitlistEntry>(free: number | null, list: readonly T[]): T[] {
  const sorted = sortWaitlist(list);
  if (free === null) return sorted;
  const out: T[] = [];
  let left = free;
  for (const e of sorted) {
    if (left < 1) break;
    if (e.persons > left) continue;
    out.push(e);
    left -= e.persons;
  }
  return out;
}

/** Platz in der Warteliste (1 = als Nächstes), null = nicht auf der Liste. */
export function waitlistPosition(list: readonly WaitlistEntry[], key: string): number | null {
  const i = sortWaitlist(list).findIndex((e) => e.key === key);
  return i < 0 ? null : i + 1;
}

/** Nachgerückt wird bis zum Beginn, auch nach der Anmeldefrist, aber nicht bei abgesagten Anlässen. */
export function canPromote(e: { isCancelled: boolean; rsvpEnabled: boolean; startsAt: Date }, now: Date) {
  return !e.isCancelled && e.rsvpEnabled && e.startsAt.getTime() > now.getTime();
}

export const memberKey = (userId: string) => `m:${userId}`;
export const guestKey = (guestId: string) => `g:${guestId}`;
