/** Rückerstattung von Online-Zahlungen: reine Regeln (getestet in refund.test.ts). */

export type RefundState = { status: string; amountCents: number };

/** Erledigte Rückerstattungen. */
export const refundedCents = (refunds: RefundState[]) => refunds.reduce((a, r) => a + (r.status === "DONE" ? r.amountCents : 0), 0);

/** Was noch zurückerstattet werden kann. Unklare Erstattungen gelten bis zur Klärung als ausgeführt. */
export function refundableCents(payment: { status: string; amountCents: number }, refunds: RefundState[]): number {
  if (payment.status !== "PAID") return 0;
  return Math.max(0, payment.amountCents - refunds.reduce((a, r) => a + (r.status === "FAILED" ? 0 : r.amountCents), 0));
}

/** Was von mehreren Online-Zahlungen jetzt zurückgehen kann. Zahlungen mit unklarer Erstattung zählen nicht: zuerst klären. */
export const onlineRefundableCents = (payments: Array<{ status: string; amountCents: number; refunds: RefundState[] }>) =>
  payments.reduce((a, p) => a + (p.refunds.some((r) => r.status === "PENDING") ? 0 : refundableCents(p, p.refunds)), 0);

export type RefundBlock = "notPaid" | "open" | "manual" | "amount";

/** Warum eine Rückerstattung nicht möglich ist (null = möglich). */
export function refundBlock(p: { status: string; amountCents: number; bookingPaymentStatus?: string | null }, refunds: RefundState[], amountCents: number): RefundBlock | null {
  if (p.status !== "PAID") return "notPaid";
  // Reservation von Hand als erstattet vermerkt: Das Geld ist schon auf anderem Weg zurück.
  if (p.bookingPaymentStatus === "REFUNDED") return "manual";
  // Erst klären, ob die letzte geklappt hat, sonst ginge das Geld womöglich zweimal raus.
  if (refunds.some((r) => r.status === "PENDING")) return "open";
  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > refundableCents(p, refunds)) return "amount";
  return null;
}

/** So lange kann die Anfrage an den Anbieter noch laufen: erst danach von Hand klären. */
export const REFUND_RESOLVE_AFTER_MS = 2 * 60_000;
