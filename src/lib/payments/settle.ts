import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { formatMoney } from "@/lib/money";
import { addPartPayment, lockFeeInvoice } from "@/modules/billing/part-payments";
import type { Prisma } from "@/generated/prisma/client";
import { appendPaymentNote, feeOpenCents } from "@/modules/billing/types";
import { feeInvoiceTitle } from "@/modules/billing/fee-title";
import { getActiveProvider } from "./index";
import { providerLabel } from "./catalog";
import { assertOnlinePayable, feeInvoiceSettlement, onlinePaymentNote, paymentDetailsJson, paymentReviewFromDetails, settlementDecision, type PaymentReview } from "./logic";
import { isKioskReleasedNote } from "@/modules/kiosk/logic";
import type { CheckoutInput, PaymentProvider, StatusResult } from "./types";

/**
 * Verbuchen von Online-Zahlungen (Reservationen, Beitragsrechnungen und Anlässe ohne Konto).
 * Grundsätze:
 * - Status kommt immer vom Anbieter selbst (API-Abfrage oder signierter Webhook).
 * - Betrag und Währung müssen exakt passen, sonst bleibt die Zahlung offen.
 * - Idempotent: eine Zahlung wird genau einmal als bezahlt verbucht (bedingtes Update).
 */

export type PaymentTarget = { kind: "BOOKING"; bookingId: string } | { kind: "FEE_INVOICE"; feeInvoiceId: string } | { kind: "EVENT_GUEST"; eventGuestId: string };

/** Checkout beim Anbieter anlegen und die Daten für den Payment-Datensatz liefern. */
export async function beginCheckout(provider: PaymentProvider, target: PaymentTarget, input: CheckoutInput) {
  // Munition und andere Quellen dürfen nie online bezahlt werden.
  assertOnlinePayable(target.kind);
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) throw new Error("Ungültiger Betrag für Online-Zahlung");
  const result = await provider.createCheckout(input);
  const paymentData: Prisma.PaymentUncheckedCreateInput = {
    tenantId: input.tenantId,
    bookingId: target.kind === "BOOKING" ? target.bookingId : null,
    feeInvoiceId: target.kind === "FEE_INVOICE" ? target.feeInvoiceId : null,
    eventGuestId: target.kind === "EVENT_GUEST" ? target.eventGuestId : null,
    provider: provider.key,
    providerRef: result.providerRef.slice(0, 191),
    status: "PENDING",
    amountCents: input.amountCents,
    currency: input.currency.toUpperCase(),
  };
  return { redirectUrl: result.redirectUrl, paymentData };
}

export type SettleOutcome = "PAID" | "ALREADY_PAID" | "MISMATCH" | "NOT_FOUND";

const paymentInclude = {
  booking: { select: { id: true, tenantId: true, status: true, adminNote: true } },
  feeInvoice: { select: { id: true, tenantId: true, userId: true, number: true, status: true, paymentNote: true, amountCents: true, currency: true, categoryName: true, runId: true, membershipId: true, year: true, run: { select: { title: true } } } },
} satisfies Prisma.PaymentInclude;

function paymentTenantId(p: { tenantId: string | null; booking: { tenantId: string } | null; feeInvoice: { tenantId: string } | null }) {
  return p.tenantId ?? p.booking?.tenantId ?? p.feeInvoice?.tenantId ?? null;
}

/**
 * Zahlung als bezahlt verbuchen (Reservation bzw. Beitragsrechnung nachführen).
 * `reported`: Betrag und Währung, die der Anbieter gemeldet hat.
 */
export async function settlePayment(paymentId: string, reported: { amountCents?: number | null; currency?: string | null }, details?: unknown): Promise<SettleOutcome> {
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: paymentInclude });
  if (!p) return "NOT_FOUND";
  const decision = settlementDecision(p, reported);
  if (decision === "ALREADY_PAID") return "ALREADY_PAID";
  const tenantId = paymentTenantId(p);
  if (decision === "MISMATCH") {
    const note = `gemeldet ${reported.amountCents ?? "?"} ${reported.currency ?? "?"}, erwartet ${p.amountCents} ${p.currency}`;
    // Nur einmal festhalten: Rücksprungseite (Poller) und Webhooks fragen dieselbe Zahlung mehrfach ab.
    const prev = paymentReviewFromDetails(p.detailsJson);
    if (prev?.kind === "AMOUNT_MISMATCH" && prev.note === note) return "MISMATCH";
    const marked = await db.payment.updateMany({
      where: { id: p.id, status: { notIn: ["PAID", "REFUNDED"] }, detailsJson: p.detailsJson },
      data: { detailsJson: paymentDetailsJson(details, { kind: "AMOUNT_MISMATCH", note }) },
    });
    if (marked.count) {
      console.warn(`Zahlung ${p.id}: gemeldeter Betrag (${reported.amountCents ?? "?"} ${reported.currency ?? "?"}) passt nicht zu ${p.amountCents} ${p.currency}.`);
      await audit({ tenantId, actorName: `Online-Zahlung (${providerLabel(p.provider)})`, action: "payment.amount_mismatch", entity: "Payment", entityId: p.id, detail: note });
    }
    return "MISMATCH";
  }

  const now = new Date();
  const label = providerLabel(p.provider);
  // Dynamischer Import: Dieses Modul startet selbst Zahlungen und importiert settle.
  const events = p.eventGuestId ? await import("@/modules/events/guest-payment-service") : null;
  type FeeEffect = { kind: "paid" | "part" | "note"; note?: string } | null;
  const result = await db.$transaction(async (tx) => {
    // Anmeldung vor der Zahlung sperren (überall gleiche Reihenfolge, sonst Verklemmung bei zwei Zahlungen im selben Moment).
    if (events && p.eventGuestId) await events.lockGuestBalance(tx, p.eventGuestId);
    // Bedingtes Update: nur der erste Aufruf (Webhook oder Rücksprung) verbucht.
    const res = await tx.payment.updateMany({ where: { id: p.id, status: { notIn: ["PAID", "REFUNDED"] } }, data: { status: "PAID", paidAt: now, detailsJson: JSON.stringify(details ?? null) } });
    if (res.count === 0) return { settled: false as const, lateBooking: false, guestSurplus: false, fee: null as FeeEffect };

    let lateBooking = false;
    let review: PaymentReview | null = null;
    if (p.booking) {
      // Zahlung nach (automatischer) Stornierung: Geld ist eingegangen, Platz aber nicht mehr reserviert.
      // Sperrend lesen: Eine Stornierung im selben Moment wäre im vorher gelesenen Stand nicht sichtbar.
      const [cur] = await tx.$queryRaw<{ status: string; adminNote: string | null }[]>`SELECT status, adminNote FROM \`Booking\` WHERE id = ${p.booking.id} FOR UPDATE`;
      const booking = cur ?? p.booking;
      lateBooking = ["CANCELLED", "REJECTED"].includes(booking.status);
      const lateNote = lateBooking ? "Zahlung nach Stornierung eingegangen – Rückerstattung prüfen." : null;
      await tx.booking.update({
        where: { id: p.booking.id },
        data: { paymentStatus: "PAID", paidAt: now, ...(lateNote ? { adminNote: [booking.adminNote, lateNote].filter(Boolean).join(" ").slice(-191) } : {}) },
      });
      if (lateNote) review = { kind: "REFUND", note: lateNote };
    }

    let fee: FeeEffect = null;
    if (p.feeInvoice) {
      // Sperrend lesen (SELECT … FOR UPDATE): ein gewöhnliches Lesen sähe unter REPEATABLE READ noch
      // «offen», obwohl eine parallele Online- oder Bankzahlung die Rechnung gerade als bezahlt verbucht.
      // Mit der Zeilensperre wartet diese Transaktion und entscheidet auf dem festgeschriebenen Stand.
      const inv = await lockFeeInvoice(tx, p.feeInvoice.id);
      if (inv) {
        const base = feeInvoiceSettlement(inv, label, { openCents: feeOpenCents(inv), receivedCents: p.amountCents });
        // Storniert und Schützenstube-Einträge freigegeben: die Konsumationen sind bereits freigegeben (wieder offen bzw. neu verrechnet).
        const s = base.action === "NOTE_ONLY" && inv.status === "CANCELLED" && isKioskReleasedNote(inv.paymentNote)
          ? { ...base, note: `Online (${label}) nach Storno und Freigabe bezahlt – Rückerstattung nötig` }
          : base;
        if (s.action === "MARK_PAID") {
          await tx.feeInvoice.update({
            where: { id: p.feeInvoice.id },
            data: { status: "PAID", paidAt: now, paymentNote: appendPaymentNote(inv.paymentNote, s.note ?? onlinePaymentNote(label)) },
          });
          fee = { kind: "paid" };
          if (s.note) review = { kind: "REFUND", note: s.note };
        } else if (s.action === "PART") {
          await addPartPayment(tx, inv, { amountCents: p.amountCents, paidAt: now, method: "ONLINE", note: label, paymentId: p.id });
          fee = { kind: "part" };
        } else {
          await tx.feeInvoice.update({ where: { id: p.feeInvoice.id }, data: { paymentNote: appendPaymentNote(inv.paymentNote, s.note) } });
          fee = { kind: "note", note: s.note };
          review = { kind: "REFUND", note: s.note };
        }
      }
    }
    // Anlass: Während der Bezahlung abgemeldet, bar bezahlt, doppelt bezahlt oder weniger Personen
    let guestSurplus = false;
    if (events && p.eventGuestId) {
      const cur = await events.lockGuestBalance(tx, p.eventGuestId);
      guestSurplus = !!cur && cur.balance.surplusCents > 0;
      if (guestSurplus) review = { kind: "REFUND", note: `Mehr bezahlt als geschuldet (${formatMoney(cur!.balance.surplusCents, p.currency)}): Rückerstattung prüfen.` };
    }
    // Rückerstattungsfälle an der Zahlung selbst markieren (Admin-Zahlungslisten, Rücksprungseite).
    if (review) await tx.payment.update({ where: { id: p.id }, data: { detailsJson: paymentDetailsJson(details, review) } });
    return { settled: true as const, lateBooking, guestSurplus, fee };
  });

  if (!result.settled) return "ALREADY_PAID";
  if (result.lateBooking) console.warn(`Zahlung ${p.id} für stornierte Buchung ${p.booking?.id} eingegangen.`);
  // Bestätigung an das Mitglied (nur beim ersten Verbuchen, siehe bedingtes Update oben).
  // Dynamischer Import: payment-flow importiert dieses Modul selbst.
  if (p.booking && !result.lateBooking) {
    const bookingId = p.booking.id;
    void import("@/modules/bookings/payment-flow")
      .then((m) => m.notifyBookingPaid(bookingId))
      .catch((e) => console.error("Zahlungsbestätigung Reservation fehlgeschlagen:", (e as Error).message));
  }

  if (events && p.eventGuestId) {
    const guestId = p.eventGuestId;
    await audit({ tenantId, actorId: null, actorName: `Online-Zahlung (${label})`, action: "event.guest.paid_online", entity: "EventGuest", entityId: guestId, detail: formatMoney(p.amountCents, p.currency) });
    if (result.guestSurplus) void events.notifyGuestSurplus(guestId);
    void import("@/modules/events/public-service")
      .then((m) => m.mailGuest(guestId, "paid", { dedupeKey: `event-guest-paid:${p.id}`, amountCents: p.amountCents }))
      .catch((e) => console.error("Zahlungsbestätigung Anlass fehlgeschlagen:", (e as Error).message));
  }

  if (p.feeInvoice && result.fee) {
    const inv = p.feeInvoice;
    const amount = formatMoney(p.amountCents, p.currency);
    await audit({
      tenantId,
      actorId: null,
      actorName: `Online-Zahlung (${label})`,
      action: result.fee.kind === "paid" ? "billing.invoice.paid_online" : result.fee.kind === "part" ? "billing.part_payment.online" : "billing.invoice.online_payment_extra",
      entity: "FeeInvoice",
      entityId: inv.id,
      detail: result.fee.kind !== "note" ? `${inv.number} ${amount} via ${label}` : `${inv.number} ${amount}: ${result.fee.note ?? ""}`,
    });
    if (result.fee.kind === "paid" && inv.userId) {
      const title = feeInvoiceTitle(inv, `Mitgliederbeitrag ${inv.year}`);
      void notify({
        tenantId: inv.tenantId,
        userIds: [inv.userId],
        topic: "invoices",
        title: "Zahlung erhalten",
        body: `Danke! Die Rechnung ${inv.number} (${title}) über ${amount} ist online bezahlt.`,
        url: "/payments",
        tag: `invoice:${inv.id}`,
        dedupeKey: `fee-paid-online:${inv.id}`,
      }).catch((e) => console.error("Zahlungsbestätigung fehlgeschlagen:", (e as Error).message));
    }
  }
  return "PAID";
}

/** Zahlung anhand der Anbieter-Referenz verbuchen – nur innerhalb von Verein und Anbieter des Webhooks. */
export async function settleByProviderRef(
  scope: { tenantId: string; provider: string },
  providerRef: string,
  reported: { amountCents?: number | null; currency?: string | null },
  details?: unknown,
): Promise<SettleOutcome> {
  const p = await findPaymentByProviderRef(scope, providerRef);
  if (!p) return "NOT_FOUND";
  return settlePayment(p.id, reported, details);
}

export async function findPaymentByProviderRef(scope: { tenantId: string; provider: string }, providerRef: string) {
  return db.payment.findFirst({
    where: {
      providerRef,
      provider: scope.provider,
      OR: [{ tenantId: scope.tenantId }, { booking: { tenantId: scope.tenantId } }, { feeInvoice: { tenantId: scope.tenantId } }],
    },
    orderBy: { createdAt: "desc" },
  });
}

/** Laufende Zahlung als fehlgeschlagen markieren (bezahlte bleiben unangetastet). */
export async function markPaymentFailed(paymentId: string, details?: unknown) {
  const p = await db.payment.findUnique({ where: { id: paymentId }, select: { id: true, bookingId: true } });
  if (!p) return;
  await db.$transaction(async (tx) => {
    const res = await tx.payment.updateMany({ where: { id: p.id, status: "PENDING" }, data: { status: "FAILED", detailsJson: JSON.stringify(details ?? null) } });
    if (res.count && p.bookingId) await tx.booking.updateMany({ where: { id: p.bookingId, paymentStatus: { not: "PAID" } }, data: { paymentStatus: "FAILED" } });
  });
}

/** `needsReview`: Betrag passt nicht – der Verein muss prüfen, erneutes Abfragen bringt nichts. */
export type RefreshResult = { status: "PAID" | "PENDING" | "FAILED"; error?: string; needsReview?: boolean };

/** Status einer Zahlung beim Anbieter abfragen und verbuchen (Rücksprungseite). */
export async function refreshPaymentStatus(paymentId: string): Promise<RefreshResult> {
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: paymentInclude });
  if (!p) return { status: "PENDING" };
  if (p.status === "PAID" || p.status === "REFUNDED") return { status: "PAID" };
  const tenantId = paymentTenantId(p);
  if (!tenantId) return { status: "PENDING" };
  const provider = await getActiveProvider(tenantId, p.provider);
  if (!provider) return { status: p.status === "FAILED" ? "FAILED" : "PENDING" };
  let v: StatusResult;
  try {
    v = await provider.fetchStatus(p.providerRef);
  } catch (e) {
    console.error("Zahlungsprüfung fehlgeschlagen:", e);
    return { status: "PENDING", error: e instanceof Error ? e.message : String(e) };
  }
  if (v.status === "PAID") {
    const outcome = await settlePayment(p.id, v, v.details);
    if (outcome === "MISMATCH") return { status: "PENDING", needsReview: true, error: "Der gemeldete Betrag stimmt nicht mit der Rechnung überein. Der Verein prüft die Zahlung." };
    return { status: "PAID" };
  }
  if (v.status === "FAILED") {
    await markPaymentFailed(p.id, v.details);
    return { status: "FAILED" };
  }
  return { status: "PENDING" };
}
