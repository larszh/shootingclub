/**
 * Reservieren ohne Konto: reine Regeln (getestet in guest.test.ts).
 * Ohne DB und ohne "server-only", auch in Client-Komponenten nutzbar.
 */
import { guestSignupSchema } from "@/modules/events/public";

export const publicBookingPath = (token: string) => `/r/${token}`;
export const guestBookingPath = (manageToken: string) => `/r/g/${manageToken}`;

/** So viele kommende Reservationen darf eine E-Mail-Adresse ohne Konto gleichzeitig haben. */
export const GUEST_OPEN_MAX = 3;
/** So lange bleibt ein Termin ohne Online-Zahlung reserviert. */
export const PAY_MINUTES = 30;
/** Nach einer Freigabe: Die Zusage kann abends kommen, darum mehr Zeit. */
const PAY_HOURS_AFTER_APPROVAL = 24;

/** Kontakt der Person, die ohne Konto reserviert (gleiche Regeln wie bei den Anlässen). */
export const guestContactSchema = guestSignupSchema.pick({ name: true, email: true, phone: true });

/** Wer reserviert hat: Mitglied, sonst Person ohne Konto, sonst «Gast» (gelöschtes Konto oder gelöschte Angaben). */
export function bookerName(b: { user: { name: string } | null; guestName: string | null }): string {
  return b.user?.name ?? b.guestName ?? "Gast";
}

/** Frist für die Online-Zahlung nach der Freigabe: 24 Stunden, höchstens bis zum Beginn, mindestens 30 Minuten. */
export function payByAfterApproval(now: Date, startsAt: Date): Date {
  const latest = Math.min(now.getTime() + PAY_HOURS_AFTER_APPROVAL * 3_600_000, startsAt.getTime());
  return new Date(Math.max(latest, now.getTime() + PAY_MINUTES * 60_000));
}

/** Bis wann bezahlt sein muss, sonst wird der Termin wieder frei. null = keine offene Online-Zahlung. */
export function payDeadline(b: { status: string; paymentMethod: string; paymentStatus: string; payBy: Date | null; confirmedAt: Date | null; createdAt: Date }): Date | null {
  if (b.status !== "CONFIRMED" || b.paymentMethod !== "ONLINE" || !["UNPAID", "PENDING", "FAILED"].includes(b.paymentStatus)) return null;
  return b.payBy ?? new Date((b.confirmedAt ?? b.createdAt).getTime() + PAY_MINUTES * 60_000);
}

export type GuestPay = "ONLINE" | "CASH";

/** Zahlungsarten ohne Konto. Eine Rechnung gibt es nicht: Ohne Adresse wäre sie nicht einzutreiben. */
export function guestPayChoices(s: { guestOnline: boolean; guestOnsite: boolean }, providerReady: boolean): GuestPay[] {
  return [...(s.guestOnline && providerReady ? (["ONLINE"] as const) : []), ...(s.guestOnsite ? (["CASH"] as const) : [])];
}
