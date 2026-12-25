/**
 * Bezahlen ohne Konto: reine Regeln (getestet in guest-payment.test.ts).
 * Ohne DB und ohne "server-only", auch in Client-Komponenten nutzbar.
 */
import { onlineRefundableCents, type RefundState } from "@/lib/payments/refund-rules";

/** Höchster Preis pro Person (Tippfehler abfangen). */
export const MAX_GUEST_PRICE_CENTS = 1_000_000;

/** «20», «20.50» oder «1'200,00» → Rappen; leer oder 0 → null (gratis); undefined = ungültig. */
export function parseGuestPrice(v: string | undefined): number | null | undefined {
  const s = (v ?? "").trim();
  if (!s) return null;
  if (!/^\d[\d'’ ]*([.,]\d{1,2})?$/.test(s)) return undefined;
  const cents = Math.round(Number(s.replace(/['’ ]/g, "").replace(",", ".")) * 100);
  return cents > MAX_GUEST_PRICE_CENTS ? undefined : cents || null;
}

export type GuestMoney = {
  status: string;
  persons: number;
  unitPriceCents: number | null;
  payments: Array<{ status: string; amountCents: number; refundedCents: number; refunds: RefundState[] }>;
  cash: Array<{ amountCents: number }>;
};

export type GuestBalance = {
  /** Geschuldet: nur mit Platz am Anlass (nicht auf der Warteliste, abgemeldet oder abgesagt) */
  dueCents: number;
  onlineCents: number;
  cashCents: number;
  paidCents: number;
  openCents: number;
  /** Zu viel beim Verein (abgemeldet, abgesagt, weniger Personen): davon online bzw. bar zurückzugeben */
  surplusCents: number;
  surplusOnlineCents: number;
  surplusCashCents: number;
};

export function guestBalance(g: GuestMoney, eventCancelled: boolean): GuestBalance {
  const dueCents = g.status === "CONFIRMED" && !eventCancelled ? (g.unitPriceCents ?? 0) * g.persons : 0;
  const onlineCents = g.payments.reduce((a, p) => a + (p.status === "PAID" || p.status === "REFUNDED" ? p.amountCents - p.refundedCents : 0), 0);
  const cashCents = g.cash.reduce((a, c) => a + c.amountCents, 0);
  const paidCents = onlineCents + cashCents;
  const surplusCents = Math.max(0, paidCents - dueCents);
  const surplusOnlineCents = Math.min(surplusCents, onlineCents);
  return {
    dueCents, onlineCents, cashCents, paidCents,
    openCents: Math.max(0, dueCents - paidCents),
    surplusCents, surplusOnlineCents, surplusCashCents: surplusCents - surplusOnlineCents,
  };
}

/** Wie viel von welcher Zahlung zurückgeht; Zahlungen mit unklarer Erstattung bleiben aussen vor. */
export function planGuestRefund<P extends GuestMoney["payments"][number] & { id: string }>(payments: P[], surplusOnlineCents: number): Array<{ paymentId: string; amountCents: number }> {
  let rest = surplusOnlineCents;
  const out: Array<{ paymentId: string; amountCents: number }> = [];
  for (const p of payments) {
    const amountCents = Math.min(rest, onlineRefundableCents([p]));
    if (amountCents <= 0) continue;
    out.push({ paymentId: p.id, amountCents });
    rest -= amountCents;
  }
  return out;
}
