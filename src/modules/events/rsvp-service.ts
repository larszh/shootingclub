import "server-only";
import { db } from "@/lib/db";
import { freeSeats } from "./public";
import { countSeats, lockEvent } from "./public-service";
import type { RsvpStatus } from "./types";

export type SaveRsvpInput = {
  eventId: string;
  userId: string;
  status: RsvpStatus;
  guests: number;
  /** undefined = Bemerkung unverändert lassen */
  note?: string | null;
  /** Anmeldefrist vorbei: nur noch abmelden (gilt nicht, wenn der Verein einträgt) */
  late?: boolean;
  /** Reicht der Platz nicht, auf die Warteliste statt ablehnen */
  waitlist?: boolean;
  now?: Date;
};
export type SaveRsvpResult = { ok: true; saved: RsvpStatus; previous: RsvpStatus | null; freed: boolean } | { ok: false; code: "late" } | { ok: false; code: "seats"; free: number };

/** An- oder Abmeldung speichern und dabei die Plätze prüfen. Danach bei `freed` promoteWaitlist() aufrufen. */
export async function saveRsvp(i: SaveRsvpInput): Promise<SaveRsvpResult> {
  const now = i.now ?? new Date();
  const guests = i.status === "NO" ? 0 : i.guests;
  return db.$transaction(async (tx): Promise<SaveRsvpResult> => {
    // Zeile sperren, damit parallele Zusagen die Kapazität nicht gemeinsam überschreiten
    await lockEvent(tx, i.eventId);
    const where = { eventId_userId: { eventId: i.eventId, userId: i.userId } };
    const prev = await tx.eventRsvp.findUnique({ where, select: { status: true, guests: true, waitlistedAt: true } });
    if (i.late && prev?.status !== "YES" && prev?.status !== "WAIT") return { ok: false, code: "late" };
    let saved: RsvpStatus = i.status;
    if (i.status === "YES" || i.status === "WAIT") {
      const { capacity } = await tx.event.findUniqueOrThrow({ where: { id: i.eventId }, select: { capacity: true } });
      const free = freeSeats(capacity, await countSeats(tx, i.eventId, { exceptUserId: i.userId }));
      // Wer schon dabei ist und nicht mehr Personen mitbringt, darf immer speichern (auch wenn der Verein die Plätze gekürzt hat)
      const fits = free === null || 1 + guests <= free || (prev?.status === "YES" && guests <= prev.guests);
      if (i.status === "YES" && !fits && !i.waitlist) return { ok: false, code: "seats", free: Math.max(0, free) };
      // Inzwischen hat es doch Platz: direkt zusagen
      saved = fits ? "YES" : "WAIT";
    }
    // Wer schon wartet, behält beim Ändern seinen Rang
    const waitlistedAt = saved === "WAIT" ? (prev?.status === "WAIT" ? (prev.waitlistedAt ?? now) : now) : null;
    const data = { status: saved, guests, waitlistedAt, ...(i.note === undefined ? {} : { note: i.note }) };
    await tx.eventRsvp.upsert({ where, update: data, create: { eventId: i.eventId, userId: i.userId, ...data } });
    return { ok: true, saved, previous: (prev?.status as RsvpStatus | undefined) ?? null, freed: prev?.status === "YES" && (saved !== "YES" || guests < prev.guests) };
  });
}
