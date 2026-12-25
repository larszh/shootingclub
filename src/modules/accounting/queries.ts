import "server-only";
import { db } from "@/lib/db";
import { addDays, formatDateZurich, zurichToUtc } from "@/lib/time";
import { feeInvoiceTitle, isStandaloneFeeInvoice } from "@/modules/billing/fee-title";
import { buildJournal, feeInvoiceKind, isPaidOnline, journalTotals, kioskCashDocuments, ONLINE_SETTLE_WINDOW_MS, reversalDate, summarizeAccounts, type JournalDocument, type OnlinePayment } from "./journal";
import { paymentReviewFromDetails } from "@/lib/payments/logic";
import { ACCOUNT_LABEL, toAccountPlan, type AccountPlan } from "./types";
import { eventKey, loadAccountingEventDates } from "./events";

/**
 * Lädt die Belege eines Vereins für den Buchhaltungsexport und normalisiert sie für buildJournal.
 * Bewusst unabhängig davon, ob die Module heute aktiv sind: Rechnungen aus einem später
 * ausgeschalteten Modul gehören trotzdem in die Buchhaltung.
 */

export async function getAccountPlan(tenantId: string): Promise<AccountPlan> {
  const row = await db.accountingSettings.findUnique({ where: { tenantId } });
  return toAccountPlan(row);
}

/** UTC-Grenzen eines Zeitraums aus Schweizer Kalendertagen: [start, end). */
export function periodBounds(from: string, to: string) {
  return { start: zurichToUtc(from, "00:00"), end: zurichToUtc(addDays(to, 1), "00:00") };
}

const PAYMENT_DONE = ["PAID", "REFUNDED"];

type PaymentRow = { id: string; provider: string; status: string; amountCents: number; currency: string; createdAt: Date; updatedAt: Date; paidAt: Date | null; detailsJson: string | null; refunds: Array<{ amountCents: number; doneAt: Date | null; createdAt: Date; toDebtors: boolean }> };

/** Verbucht am (ältere Zahlungen ohne Spalte: letzte Änderung bzw. Erstellung). */
const settledAt = (p: PaymentRow) => p.paidAt ?? (p.status === "REFUNDED" ? p.createdAt : p.updatedAt);

/**
 * Online-Zahlung normalisieren. Erstattungen über den Anbieter stehen einzeln in `refunds`; eine von Hand
 * als erstattet vermerkte Reservation (`refundedAt`) gilt für den Rest.
 */
function toOnlinePayment(p: PaymentRow, refundedAt: Date | null = null): OnlinePayment {
  const refunded = p.status === "REFUNDED";
  return {
    id: p.id,
    provider: p.provider,
    amountCents: p.amountCents,
    currency: p.currency,
    paidAt: settledAt(p),
    refundedAt: refunded ? p.updatedAt : refundedAt,
    refunds: p.refunds.map((r) => ({ amountCents: r.amountCents, at: r.doneAt ?? r.createdAt, toDebtors: r.toDebtors })),
    surplus: paymentReviewFromDetails(p.detailsJson)?.kind === "REFUND",
  };
}

/** Hat eine dieser Zahlungen die Rechnung bezahlt gesetzt? (siehe isPaidOnline) */
function paidByOnline(invoicePaidAt: Date | null, payments: PaymentRow[]) {
  if (!invoicePaidAt) return false;
  const t = invoicePaidAt.getTime();
  return payments.some((p) =>
    p.paidAt || p.status === "PAID"
      ? isPaidOnline(invoicePaidAt, [settledAt(p)])
      : t >= p.createdAt.getTime() - ONLINE_SETTLE_WINDOW_MS && t <= p.updatedAt.getTime() + ONLINE_SETTLE_WINDOW_MS,
  );
}

type EventDates = Map<string, Date>;

/**
 * Erstattungsdatum einer Reservation (paymentStatus REFUNDED): Spalte refundedAt; ältere Reservationen
 * ohne Spalte aus dem protokollierten Statuswechsel (siehe events.ts), sonst die letzte Änderung.
 */
function bookingRefundedAt(b: { id: string; paymentStatus: string; refundedAt: Date | null; updatedAt: Date }, events: EventDates) {
  return b.paymentStatus === "REFUNDED" ? reversalDate(b.refundedAt, events.get(eventKey("refund", "Booking", b.id)), b.updatedAt) : null;
}

function invoiceStatus(s: string): "OPEN" | "PAID" | "CANCELLED" {
  return s === "PAID" ? "PAID" : s === "CANCELLED" ? "CANCELLED" : "OPEN";
}

const paymentSelect = { id: true, provider: true, status: true, amountCents: true, currency: true, createdAt: true, updatedAt: true, paidAt: true, detailsJson: true,
  refunds: { where: { status: "DONE" }, select: { amountCents: true, doneAt: true, createdAt: true, toDebtors: true }, orderBy: { createdAt: "asc" } },
} as const;

export async function loadJournalDocuments(tenantId: string, from: string, to: string, opts?: { includeKioskCash?: boolean }): Promise<JournalDocument[]> {
  const { start, end } = periodBounds(from, to);
  const touched = { gte: start };

  const [fees, bookingInvoices, onlineBookingPayments, ammo, cashBookings, kioskCash, profile, eventPayments, eventCash] = await Promise.all([
    db.feeInvoice.findMany({
      where: {
        tenantId,
        issuedAt: { lt: end },
        OR: [{ issuedAt: touched }, { paidAt: touched }, { cancelledAt: touched }, { updatedAt: touched }, { payments: { some: { updatedAt: touched } } }],
      },
      select: {
        id: true, number: true, year: true, categoryName: true, amountCents: true, currency: true, status: true, issuedAt: true, paidAt: true, cancelledAt: true, updatedAt: true,
        runId: true, membershipId: true, run: { select: { title: true } },
        payments: { where: { status: { in: PAYMENT_DONE } }, select: paymentSelect, orderBy: { createdAt: "asc" } },
        partPayments: { select: { amountCents: true, paidAt: true, method: true, paymentId: true }, orderBy: { paidAt: "asc" } },
      },
    }),
    db.invoice.findMany({
      where: {
        tenantId,
        issuedAt: { lt: end },
        OR: [
          { issuedAt: touched }, { paidAt: touched }, { cancelledAt: touched },
          { booking: { updatedAt: touched } }, { booking: { refundedAt: touched } }, { booking: { payments: { some: { updatedAt: touched } } } },
        ],
      },
      select: {
        id: true, number: true, amountCents: true, currency: true, status: true, issuedAt: true, paidAt: true, cancelledAt: true,
        booking: {
          select: {
            id: true, startsAt: true, cancelledAt: true, refundedAt: true, updatedAt: true, paymentStatus: true, resource: { select: { name: true } },
            payments: { where: { status: { in: PAYMENT_DONE } }, select: paymentSelect, orderBy: { createdAt: "asc" } },
          },
        },
      },
    }),
    db.payment.findMany({
      where: {
        status: { in: PAYMENT_DONE },
        booking: { tenantId, invoice: { is: null } },
        createdAt: { lt: end },
        OR: [{ updatedAt: touched }, { booking: { updatedAt: touched } }, { booking: { refundedAt: touched } }],
      },
      select: { ...paymentSelect, booking: { select: { id: true, startsAt: true, paymentStatus: true, refundedAt: true, updatedAt: true, resource: { select: { name: true } } } } },
    }),
    db.ammoOrder.findMany({
      where: {
        tenantId,
        invoiceNumber: { not: null },
        invoiceIssuedAt: { lt: end },
        OR: [{ invoiceIssuedAt: touched }, { paidAt: touched }, { cancelledAt: touched }, { updatedAt: touched }],
      },
      select: { id: true, invoiceNumber: true, invoiceIssuedAt: true, totalCents: true, currency: true, status: true, paymentStatus: true, paidAt: true, cancelledAt: true, updatedAt: true },
    }),
    // Reservationen «Bar / vor Ort», ohne Rechnung und ohne Online-Zahlung. Dazu Reservationen «online»,
    // bei denen die Verwaltung das Geld von Hand als erhalten gemeldet hat (es gibt keine bezahlte Zahlung).
    db.booking.findMany({
      where: {
        tenantId,
        AND: [{ OR: [{ paymentMethod: "CASH" }, { paymentMethod: "ONLINE", payments: { none: { status: { in: PAYMENT_DONE } } } }] }],
        paymentStatus: { in: PAYMENT_DONE },
        totalCents: { gt: 0 },
        invoice: { is: null },
        createdAt: { lt: end },
        OR: [{ paidAt: touched }, { updatedAt: touched }, { refundedAt: touched }],
      },
      select: { id: true, startsAt: true, paidAt: true, createdAt: true, updatedAt: true, refundedAt: true, totalCents: true, currency: true, paymentStatus: true, resource: { select: { name: true } } },
    }),
    // Barverkäufe der Schützenstube (Gäste und Mitglieder «bar»): nur im Zeitraum, ein Beleg pro Tag.
    opts?.includeKioskCash === false
      ? Promise.resolve([])
      : db.kioskEntry.findMany({ where: { tenantId, paidCash: true, createdAt: { gte: start, lt: end } }, select: { createdAt: true, totalCents: true } }),
    db.billingProfile.findUnique({ where: { tenantId }, select: { currency: true } }),
    db.payment.findMany({
      where: { status: { in: PAYMENT_DONE }, eventGuest: { tenantId }, createdAt: { lt: end }, updatedAt: touched },
      select: { ...paymentSelect, eventGuest: { select: { event: { select: { title: true, startsAt: true } } } } },
    }),
    db.eventGuestCash.findMany({
      where: { guest: { tenantId }, createdAt: { gte: start, lt: end } },
      select: { id: true, amountCents: true, createdAt: true, guest: { select: { currency: true, event: { select: { title: true, startsAt: true } } } } },
    }),
  ]);

  // Storno- und Erstattungsdaten stehen in cancelledAt/refundedAt. Das Protokoll (siehe events.ts) gilt
  // für ältere Belege ohne Spalte und für Spalten, die die Migration aus updatedAt nachgetragen hat
  // (reversalDate erkennt sie); deshalb für alle stornierten bzw. erstatteten Belege laden.
  const refundedBookingIds = [
    ...bookingInvoices.filter((i) => i.booking.paymentStatus === "REFUNDED").map((i) => i.booking.id),
    ...onlineBookingPayments.flatMap((p) => (p.booking?.paymentStatus === "REFUNDED" ? [p.booking.id] : [])),
    ...cashBookings.filter((b) => b.paymentStatus === "REFUNDED").map((b) => b.id),
  ];
  const events = await loadAccountingEventDates(tenantId, [
    { entity: "FeeInvoice", ids: fees.filter((f) => f.status === "CANCELLED").map((f) => f.id) },
    { entity: "AmmoOrder", ids: ammo.filter((o) => o.paymentStatus === "CANCELLED" || o.status === "CANCELLED").map((o) => o.id) },
    { entity: "Booking", ids: [...new Set(refundedBookingIds)] },
  ]);

  // Rechnungen der Schützenstube: Beitragsrechnungen, mit denen Konsumationen verrechnet wurden.
  const kioskIds = new Set<string>();
  if (fees.length) {
    const billed = await db.kioskEntry.findMany({
      where: { tenantId, billedInvoiceId: { in: fees.map((f) => f.id) } },
      select: { billedInvoiceId: true },
      distinct: ["billedInvoiceId"],
    });
    for (const b of billed) if (b.billedInvoiceId) kioskIds.add(b.billedInvoiceId);
  }

  const docs: JournalDocument[] = [];
  const shortDate = (d: Date) => formatDateZurich(d, { weekday: undefined });

  for (const f of fees) {
    const kind = feeInvoiceKind(f.categoryName, kioskIds.has(f.id));
    const title = feeInvoiceTitle(f, `Mitgliederbeitrag ${f.year}`);
    // Jahreslauf: Titel + Kategorie (z.B. «Mitgliederbeitrag 2026 Aktiv»); Einzelrechnung: ihre Bezeichnung.
    const label = isStandaloneFeeInvoice(f) || kind !== "fee" ? title : `${title} ${f.categoryName}`;
    docs.push({
      type: "invoice", source: "FEE", id: f.id, number: f.number, kind, label,
      amountCents: f.amountCents, currency: f.currency, issuedAt: f.issuedAt, status: invoiceStatus(f.status),
      paidAt: f.paidAt, // Online-Teilzahlungen haben die Rechnung nicht bezahlt gesetzt
      paidOnline: paidByOnline(f.paidAt, f.payments.filter((p) => !f.partPayments.some((x) => x.paymentId === p.id))), refundedAt: null,
      cancelledAt: f.status === "CANCELLED" ? reversalDate(f.cancelledAt, events.get(eventKey("cancel", "FeeInvoice", f.id)), f.updatedAt) : null,
      onlinePayments: f.payments.map((p) => toOnlinePayment(p)),
      partPayments: f.partPayments.map((p) => ({ amountCents: p.amountCents, at: p.paidAt, method: p.method })),
    });
  }

  for (const i of bookingInvoices) {
    const refundedAt = bookingRefundedAt(i.booking, events);
    const onlinePaid = i.booking.payments.length > 0;
    docs.push({
      type: "invoice", source: "BOOKING", id: i.id, number: i.number, kind: "booking",
      label: `Reservation ${i.booking.resource.name} ${shortDate(i.booking.startsAt)}`,
      amountCents: i.amountCents, currency: i.currency, issuedAt: i.issuedAt, status: invoiceStatus(i.status),
      paidAt: i.paidAt, paidOnline: paidByOnline(i.paidAt, i.booking.payments),
      // Erstattung gilt für die Online-Zahlungen; ohne solche für die per Bank bezahlte Rechnung.
      refundedAt: onlinePaid ? null : refundedAt,
      // Rechnung storniert: eigenes Datum, sonst Storno der Reservation (ältere Rechnungen), sonst letzte Änderung.
      cancelledAt: i.status === "CANCELLED" ? reversalDate(i.cancelledAt, i.booking.cancelledAt, i.booking.updatedAt) : null,
      onlinePayments: i.booking.payments.map((p) => toOnlinePayment(p, refundedAt)),
    });
  }

  for (const p of onlineBookingPayments) {
    if (!p.booking) continue;
    docs.push({
      type: "payment", source: "ONLINE", id: p.id, number: `ONL-${p.id.slice(-8).toUpperCase()}`, kind: "booking",
      label: `Reservation ${p.booking.resource.name} ${shortDate(p.booking.startsAt)}`,
      payment: toOnlinePayment(p, bookingRefundedAt(p.booking, events)),
    });
  }

  for (const b of cashBookings) {
    docs.push({
      type: "payment", source: "CASH", id: b.id, number: `BAR-${b.id.slice(-8).toUpperCase()}`, kind: "booking",
      label: `Reservation ${b.resource.name} ${shortDate(b.startsAt)}`,
      payment: { id: b.id, provider: "CASH", amountCents: b.totalCents, currency: b.currency, paidAt: b.paidAt ?? b.createdAt, refundedAt: bookingRefundedAt(b, events) },
    });
  }

  const eventLabel = (e: { title: string; startsAt: Date }) => `Anlass ${e.title} ${shortDate(e.startsAt)}`;
  for (const p of eventPayments) {
    if (!p.eventGuest) continue;
    docs.push({ type: "payment", source: "ONLINE", id: p.id, number: `ONL-${p.id.slice(-8).toUpperCase()}`, kind: "event", label: eventLabel(p.eventGuest.event), payment: toOnlinePayment(p) });
  }
  // Bargeld: Rückgaben sind eigene Zeilen mit negativem Betrag, hier als Beleg nur mit Rückerstattung.
  for (const c of eventCash) {
    const back = c.amountCents < 0;
    docs.push({
      type: "payment", source: "CASH", id: c.id, number: `BAR-${c.id.slice(-8).toUpperCase()}`, kind: "event", label: eventLabel(c.guest.event),
      payment: { id: c.id, provider: "CASH", amountCents: back ? 0 : c.amountCents, currency: c.guest.currency, paidAt: c.createdAt, refundedAt: null, refunds: back ? [{ amountCents: -c.amountCents, at: c.createdAt }] : [] },
    });
  }

  for (const o of ammo) {
    if (!o.invoiceNumber || !o.invoiceIssuedAt) continue;
    const cancelled = o.paymentStatus === "CANCELLED" || o.status === "CANCELLED";
    docs.push({
      type: "invoice", source: "AMMO", id: o.id, number: o.invoiceNumber, kind: "ammo", label: "Munition",
      amountCents: o.totalCents, currency: o.currency, issuedAt: o.invoiceIssuedAt,
      status: cancelled ? "CANCELLED" : o.paymentStatus === "PAID" ? "PAID" : "OPEN",
      paidAt: o.paidAt, paidOnline: false, refundedAt: null,
      cancelledAt: cancelled ? reversalDate(o.cancelledAt, events.get(eventKey("cancel", "AmmoOrder", o.id)), o.updatedAt) : null,
      // Munition ist nie online bezahlbar (Anbieter-AGB), nur per Rechnung.
      onlinePayments: [],
    });
  }

  docs.push(...kioskCashDocuments(kioskCash, profile?.currency ?? "CHF"));

  return docs;
}

/**
 * Journal, Kontensaldi und Kontrollsumme eines Zeitraums. `includeKioskCash` (Standard an): Barverkäufe
 * der Schützenstube pro Tag als Kasse / Ertrag Schützenstube buchen; aus, wer die Kasse separat führt.
 */
export async function getAccountingJournal(tenantId: string, from: string, to: string, opts?: { includeKioskCash?: boolean }) {
  const includeKioskCash = opts?.includeKioskCash !== false;
  const [accounts, docs] = await Promise.all([getAccountPlan(tenantId), loadJournalDocuments(tenantId, from, to, { includeKioskCash })]);
  const entries = buildJournal(docs, accounts, { from, to, includeKioskCash });
  return { accounts, entries, summary: summarizeAccounts(entries, accounts, ACCOUNT_LABEL), totals: journalTotals(entries) };
}
