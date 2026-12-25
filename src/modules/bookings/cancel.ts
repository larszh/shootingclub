import "server-only";
import { db } from "@/lib/db";
import { notify, tenantUserIdsWithRole } from "@/lib/notify";
import { formatDateTime, formatMoneyLocale, getT } from "@/lib/i18n/core";
import { refundPayment, type Actor } from "@/lib/payments/refund";
import { onlineRefundableCents } from "@/lib/payments/refund-rules";

/** Hinweis an der Reservation, solange bezahltes Geld nach dem Storno noch beim Verein liegt. */
export const REFUND_NOTE = "Rückerstattung prüfen.";

/** none: nichts bezahlt · done: Geld geht online zurück · open: der Verein muss sich darum kümmern */
export type CancelRefund = "none" | "done" | "open";
export type CancelResult = { ok: false } | { ok: true; refund: CancelRefund; amountCents: number };

/**
 * Reservation stornieren und auf Wunsch online bezahltes Geld gleich zurückerstatten.
 * Die Stornierung steht zuerst fest; klappt die Rückerstattung nicht, bleibt der Hinweis stehen.
 */
export async function cancelBooking(bookingId: string, actor: Actor, opts: { refund: boolean }): Promise<CancelResult> {
  const b = await db.$transaction(async (tx) => {
    // Sperren: Eine Zahlung, die im selben Moment eingeht, darf nicht als «keine Zahlung» überschrieben werden.
    await tx.$queryRaw`SELECT id FROM \`Booking\` WHERE id = ${bookingId} FOR UPDATE`;
    const cur = await tx.booking.findUnique({ where: { id: bookingId }, select: { id: true, tenantId: true, status: true, paymentStatus: true, adminNote: true } });
    if (!cur || !["PENDING", "CONFIRMED"].includes(cur.status)) return null;
    const now = new Date();
    const paid = cur.paymentStatus === "PAID";
    await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: "CANCELLED", cancelledAt: now,
        // Offene Zahlungen entfallen mit der Stornierung; bezahlte bleiben sichtbar.
        paymentStatus: ["UNPAID", "PENDING", "FAILED"].includes(cur.paymentStatus) ? "NOT_REQUIRED" : cur.paymentStatus,
        ...(paid ? { adminNote: [cur.adminNote, REFUND_NOTE].filter(Boolean).join(" ").slice(-191) } : {}),
      },
    });
    await tx.invoice.updateMany({ where: { bookingId, status: "OPEN" }, data: { status: "CANCELLED", cancelledAt: now } });
    return { ...cur, paid };
  });
  if (!b) return { ok: false };
  if (!b.paid) return { ok: true, refund: "none", amountCents: 0 };

  let refunded = 0;
  if (opts.refund) {
    const payments = await db.payment.findMany({ where: { bookingId, status: "PAID" }, include: { refunds: { select: { status: true, amountCents: true } } } });
    for (const p of payments) {
      const amountCents = onlineRefundableCents([p]);
      if (!amountCents) continue;
      const res = await refundPayment({ tenantId: b.tenantId, paymentId: p.id, amountCents, reason: "Storniert", actor });
      if (res.ok) refunded += amountCents;
    }
    const after = await db.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { paymentStatus: true, adminNote: true } });
    if (after.paymentStatus === "REFUNDED") {
      const adminNote = after.adminNote?.replace(REFUND_NOTE, "").trim() || null;
      await db.booking.update({ where: { id: bookingId }, data: { adminNote } });
      return { ok: true, refund: "done", amountCents: refunded };
    }
  }
  void notifyRefundOpen(bookingId, actor).catch((e) => console.error("Mitteilung offene Rückerstattung:", (e as Error).message));
  return { ok: true, refund: "open", amountCents: refunded };
}

/** Verwaltung: Eine bezahlte Reservation wurde storniert, das Geld liegt noch beim Verein. */
async function notifyRefundOpen(bookingId: string, actor: Actor) {
  const b = await db.booking.findUniqueOrThrow({
    where: { id: bookingId },
    select: { tenantId: true, startsAt: true, totalCents: true, currency: true, resource: { select: { name: true } }, user: { select: { name: true } }, guestName: true },
  });
  const userIds = (await tenantUserIdsWithRole(b.tenantId, ["OWNER", "ADMIN"])).filter((id) => id !== actor.id);
  if (!userIds.length) return;
  const vars = { name: b.user?.name ?? b.guestName ?? actor.name, resource: b.resource.name };
  const localeVars = (locale: string) => ({ date: formatDateTime(b.startsAt, locale), amount: formatMoneyLocale(b.totalCents, locale, b.currency) });
  const de = getT("de");
  await notify({
    tenantId: b.tenantId, userIds, topic: "bookings",
    title: de("club.cancel.notify.title"), body: de("club.cancel.notify.body", { ...vars, ...localeVars("de") }),
    url: `/bookings/${bookingId}`, tag: `booking-refund:${bookingId}`, dedupeKey: `booking-refund-open:${bookingId}`,
    i18n: { title: "club.cancel.notify.title", body: "club.cancel.notify.body", vars, localeVars },
  });
}
