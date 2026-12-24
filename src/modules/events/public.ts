/**
 * Anmeldung ohne Konto – reine Regeln (getestet in public.test.ts).
 * Ohne DB und ohne "server-only", auch in Client-Komponenten nutzbar.
 */
import { z } from "zod";

/** Höchstens so viele Personen pro Anmeldung. */
export const MAX_PUBLIC_PERSONS = 10;
/** So viele Tage nach dem Anlass werden Name, Adresse und Bemerkung gelöscht. */
export const GUEST_RETENTION_DAYS = 90;

export const publicSignupPath = (token: string) => `/e/${token}`;
export const guestManagePath = (manageToken: string) => `/e/g/${manageToken}`;

/** Form der Tokens (base64url); alles andere wird gar nicht erst gesucht. */
export function isTokenLike(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{12,64}$/.test(v);
}

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

/** Meldungen sind Schlüssel im Wörterbuch «club». */
const base = {
  name: z.string({ error: "club.guest.v.name" }).trim().min(2, "club.guest.v.name").max(80, "club.guest.v.nameMax")
    // Der Name steht in der Mail an die eingegebene Adresse: keine Links für Werbung an Fremde
    .regex(/^(?!.*www\.)[^/\\@<>:]*$/i, "club.guest.v.name"),
  phone: z.preprocess(blank, z.string().trim().max(40, "club.guest.v.phone").regex(/^[+0-9 ()/.-]{6,40}$/, "club.guest.v.phone").optional()),
  persons: z.coerce.number({ error: "club.guest.v.persons" }).int("club.guest.v.persons").min(1, "club.guest.v.persons").max(MAX_PUBLIC_PERSONS, "club.guest.v.persons"),
  note: z.preprocess(blank, z.string().trim().max(190, "club.guest.v.note").optional()),
};
const email = z.string({ error: "club.guest.v.email" }).trim().toLowerCase().max(191, "club.guest.v.email").email("club.guest.v.email");

export const guestSignupSchema = z.object({ ...base, email });
/** Der Verein trägt jemanden ein (z.B. nach einem Anruf): E-Mail ist freiwillig. */
export const clubGuestSchema = z.object({ ...base, email: z.preprocess(blank, email.optional()) });
export const guestUpdateSchema = z.object(base);
export type GuestInput = { name: string; email?: string; phone?: string; persons: number; note?: string };

export type PublicEventState = "open" | "full" | "off" | "cancelled" | "started" | "deadline";

/** Darf sich jetzt noch jemand anmelden? `free` = freie Plätze (null = unbegrenzt). */
export function publicEventState(
  e: { publicSignup: boolean; rsvpEnabled: boolean; isCancelled: boolean; startsAt: Date; rsvpDeadline: Date | null },
  free: number | null,
  now: Date,
): PublicEventState {
  if (e.isCancelled) return "cancelled";
  if (e.startsAt.getTime() <= now.getTime()) return "started";
  if (!e.publicSignup || !e.rsvpEnabled) return "off";
  if (e.rsvpDeadline && e.rsvpDeadline.getTime() < now.getTime()) return "deadline";
  if (free !== null && free < 1) return "full";
  return "open";
}

export function freeSeats(capacity: number | null, taken: number): number | null {
  return capacity === null ? null : Math.max(0, capacity - taken);
}

/** Abmelden geht bis zum Beginn, auch nach der Anmeldefrist. */
export function canCancelGuest(e: { startsAt: Date; isCancelled: boolean }, now: Date) {
  return !e.isCancelled && e.startsAt.getTime() > now.getTime();
}

/** Zeitpunkt, vor dem Anlässe begonnen haben müssen, damit Kontaktangaben gelöscht werden. */
export function retentionCutoff(now: Date) {
  return new Date(now.getTime() - GUEST_RETENTION_DAYS * 86_400_000);
}

/** Wurde etwas geändert, das Angemeldete wissen müssen (Zeit oder Ort)? */
export function relevantChange(
  a: { startsAt: Date; endsAt: Date | null; allDay: boolean; location: string | null },
  b: { startsAt: Date; endsAt: Date | null; allDay: boolean; location: string | null },
) {
  return (
    a.startsAt.getTime() !== b.startsAt.getTime() ||
    (a.endsAt?.getTime() ?? null) !== (b.endsAt?.getTime() ?? null) ||
    a.allDay !== b.allDay ||
    (a.location ?? "").trim() !== (b.location ?? "").trim()
  );
}
