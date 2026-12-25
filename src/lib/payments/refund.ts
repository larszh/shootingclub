import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { formatMoney } from "@/lib/money";
import { formatMoneyLocale, getT } from "@/lib/i18n/core";
import { recordAccountingEvent } from "@/modules/accounting/events";
import { appendPaymentNote } from "@/modules/billing/types";
import { reducePartPayment } from "@/modules/billing/part-payments";
import { getActiveProvider } from "./index";
import { providerLabel } from "./catalog";
import { providerDetails } from "./logic";
import { refundBlock, refundedCents, REFUND_RESOLVE_AFTER_MS, type RefundBlock } from "./refund-rules";
import { RefundRejectedError } from "./types";

/**
 * Rückerstattung über den Zahlungsanbieter, ganz oder teilweise. Ablauf:
 * 1. Unter Zeilensperre prüfen und als PENDING festhalten (nie zwei gleichzeitig pro Zahlung).
 * 2. Anbieter beauftragen, ausserhalb der Transaktion.
 * 3. Ergebnis verbuchen. Abgelehnt → FAILED. Keine klare Antwort → bleibt PENDING, bis jemand beim
 *    Anbieter nachgesehen und den Ausgang bestätigt hat. So geht das Geld nie zweimal raus.
 */

/** `id: null`: jemand ohne Konto. */
export type Actor = { id: string | null; name: string };
export type RefundOutcome = { ok: true } | { ok: false; code: RefundBlock | "notFound" | "provider" | "unclear" | "tooEarly" | "rejected" | "unreachable"; detail?: string };

const inTenant = (tenantId: string) => ({ OR: [{ tenantId }, { booking: { tenantId } }, { feeInvoice: { tenantId } }] });

/** `check`: Voraussetzung des Belegs, unter dessen Sperre geprüft (z.B. ist der Betrag wirklich zu viel). */
export async function refundPayment(input: { tenantId: string; paymentId: string; amountCents: number; reason?: string | null; actor: Actor; check?: (tx: Prisma.TransactionClient) => Promise<boolean> }): Promise<RefundOutcome> {
  const { tenantId, paymentId, amountCents, actor } = input;
  const head = await db.payment.findFirst({ where: { id: paymentId, ...inTenant(tenantId) }, select: { provider: true } });
  if (!head) return { ok: false, code: "notFound" };
  const provider = await getActiveProvider(tenantId, head.provider);
  if (!provider) return { ok: false, code: "provider" };

  const started = await db.$transaction(async (tx): Promise<{ block: RefundBlock } | { id: string; providerRef: string; detailsJson: string | null; currency: string }> => {
    if (input.check && !(await input.check(tx))) return { block: "notPaid" };
    await tx.$queryRaw`SELECT id FROM \`Payment\` WHERE id = ${paymentId} FOR UPDATE`;
    const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { refunds: { select: { status: true, amountCents: true } }, booking: { select: { paymentStatus: true } } } });
    const block = refundBlock({ status: p.status, amountCents: p.amountCents, bookingPaymentStatus: p.booking?.paymentStatus }, p.refunds, amountCents);
    if (block) return { block };
    const r = await tx.paymentRefund.create({
      data: { paymentId, amountCents, currency: p.currency, reason: input.reason?.slice(0, 191) || null, createdById: actor.id, createdByName: actor.name.slice(0, 191) },
    });
    return { id: r.id, providerRef: p.providerRef, detailsJson: p.detailsJson, currency: p.currency };
  });
  if ("block" in started) return { ok: false, code: started.block };

  try {
    const res = await provider.refund({ providerRef: started.providerRef, details: providerDetails(started.detailsJson), amountCents, currency: started.currency, idempotencyKey: `refund_${started.id}` });
    await finishRefund(tenantId, started.id, actor, res.ref);
    return { ok: true };
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 1000);
    console.error(`Rückerstattung ${started.id} (${head.provider}):`, message);
    if (e instanceof RefundRejectedError) {
      await failRefund(tenantId, started.id, actor, message);
      return e.unreachable ? { ok: false, code: "unreachable" } : { ok: false, code: "rejected", detail: message };
    }
    await db.paymentRefund.updateMany({ where: { id: started.id, status: "PENDING" }, data: { error: message } });
    await audit({ tenantId, actorId: actor.id, actorName: actor.name, action: "payment.refund_unclear", entity: "Payment", entityId: paymentId, detail: message });
    return { ok: false, code: "unclear" };
  }
}

/** Unklare Rückerstattung von Hand klären, nachdem jemand beim Anbieter nachgesehen hat. */
export async function resolveRefund(input: { tenantId: string; refundId: string; done: boolean; actor: Actor; now?: Date }): Promise<RefundOutcome> {
  const r = await db.paymentRefund.findFirst({ where: { id: input.refundId, status: "PENDING", payment: inTenant(input.tenantId) } });
  if (!r) return { ok: false, code: "notFound" };
  if ((input.now ?? new Date()).getTime() - r.createdAt.getTime() < REFUND_RESOLVE_AFTER_MS) return { ok: false, code: "tooEarly" };
  const done = input.done ? await finishRefund(input.tenantId, r.id, input.actor, r.providerRef) : await failRefund(input.tenantId, r.id, input.actor, r.error);
  return done ? { ok: true } : { ok: false, code: "notFound" };
}

async function failRefund(tenantId: string, refundId: string, actor: Actor, error: string | null) {
  const res = await db.paymentRefund.updateMany({ where: { id: refundId, status: "PENDING" }, data: { status: "FAILED", error } });
  if (!res.count) return false;
  const r = await db.paymentRefund.findUniqueOrThrow({ where: { id: refundId } });
  await audit({ tenantId, actorId: actor.id, actorName: actor.name, action: "payment.refund_failed", entity: "Payment", entityId: r.paymentId, detail: `${formatMoney(r.amountCents, r.currency)}${error ? `: ${error}` : ""}` });
  return true;
}

/** Erledigt verbuchen: Summe an der Zahlung, bei voller Erstattung Status von Zahlung und Reservation. */
async function finishRefund(tenantId: string, refundId: string, actor: Actor, providerRef: string | null) {
  const now = new Date();
  const result = await db.$transaction(async (tx) => {
    const head = await tx.paymentRefund.findUniqueOrThrow({ where: { id: refundId }, select: { paymentId: true } });
    await tx.$queryRaw`SELECT id FROM \`Payment\` WHERE id = ${head.paymentId} FOR UPDATE`;
    const res = await tx.paymentRefund.updateMany({ where: { id: refundId, status: "PENDING" }, data: { status: "DONE", doneAt: now, providerRef: providerRef?.slice(0, 191) ?? null, error: null } });
    if (!res.count) return null;
    const p = await tx.payment.findUniqueOrThrow({
      where: { id: head.paymentId },
      include: { refunds: true, booking: { select: { id: true, userId: true, guestToken: true, tenantId: true, viaTenantId: true, paymentStatus: true } }, feeInvoice: { select: { id: true, userId: true, number: true, paymentNote: true } } },
    });
    const refund = p.refunds.find((r) => r.id === refundId)!;
    const total = refundedCents(p.refunds);
    const full = total >= p.amountCents;
    await tx.payment.update({ where: { id: p.id }, data: { refundedCents: total, ...(full ? { status: "REFUNDED" } : {}) } });
    let bookingRefunded = false;
    if (full && p.booking) {
      // Mehrere Zahlungen für dieselbe Reservation: erstattet ist sie erst, wenn alles zurück ist
      const others = await tx.payment.count({ where: { bookingId: p.booking.id, status: "PAID" } });
      if (!others) {
        await tx.booking.update({ where: { id: p.booking.id }, data: { paymentStatus: "REFUNDED", refundedAt: now } });
        bookingRefunded = p.booking.paymentStatus !== "REFUNDED";
      }
    }
    if (p.feeInvoice) {
      if (await reducePartPayment(tx, p.id, refund.amountCents)) await tx.paymentRefund.update({ where: { id: refundId }, data: { toDebtors: true } });
      const note = `${formatMoney(refund.amountCents, refund.currency)} online erstattet (${providerLabel(p.provider)})`;
      await tx.feeInvoice.update({ where: { id: p.feeInvoice.id }, data: { paymentNote: appendPaymentNote(p.feeInvoice.paymentNote, note) } });
    }
    return { p, refund, bookingRefunded };
  });
  if (!result) return false;
  const { p, refund } = result;
  await audit({ tenantId, actorId: actor.id, actorName: actor.name, action: "payment.refund", entity: "Payment", entityId: p.id, detail: `${formatMoney(refund.amountCents, refund.currency)} via ${providerLabel(p.provider)}${refund.reason ? `: ${refund.reason}` : ""}` });
  if (result.bookingRefunded && p.booking) {
    await recordAccountingEvent({ tenantId, kind: "refund", entity: "Booking", entityId: p.booking.id, actorId: actor.id, actorName: actor.name });
  }
  if (p.eventGuestId) {
    const guestId = p.eventGuestId;
    void import("@/modules/events/public-service")
      .then((m) => m.mailGuest(guestId, "refunded", { dedupeKey: `event-guest-refund:${refund.id}`, amountCents: refund.amountCents }))
      .catch((e) => console.error("Mitteilung Rückerstattung:", (e as Error).message));
  }
  if (p.booking?.guestToken) {
    const bookingId = p.booking.id;
    void import("@/modules/bookings/public-service")
      .then((m) => m.mailBookingGuest(bookingId, "refunded", { dedupeKey: `booking-guest-refund:${refund.id}`, amountCents: refund.amountCents }))
      .catch((e) => console.error("Mitteilung Rückerstattung:", (e as Error).message));
  }
  const userId = p.booking?.userId ?? p.feeInvoice?.userId;
  if (userId) {
    const localeVars = (locale: string) => ({ amount: formatMoneyLocale(refund.amountCents, locale, refund.currency) });
    const de = getT("de");
    const doc = p.feeInvoice ? ".invoice" : ".booking";
    const vars = { number: p.feeInvoice?.number ?? "" };
    void notify({
      tenantId: p.booking ? (p.booking.viaTenantId ?? p.booking.tenantId) : tenantId,
      userIds: [userId],
      topic: p.booking ? "bookings" : "invoices",
      title: de("club.refund.notify.title"),
      body: de(`club.refund.notify${doc}`, { ...vars, ...localeVars("de") }),
      url: p.booking ? `/bookings/${p.booking.id}` : "/payments",
      tag: `refund:${refund.id}`,
      dedupeKey: `refund:${refund.id}`,
      i18n: { title: "club.refund.notify.title", body: `club.refund.notify${doc}`, vars, localeVars },
    }).catch((e) => console.error("Mitteilung Rückerstattung:", (e as Error).message));
  }
  return true;
}

/** Eine Online-Zahlung mit ihren Rückerstattungen für die Verwaltung. */
export async function getTenantPayment(tenantId: string, paymentId: string) {
  return db.payment.findFirst({
    where: { id: paymentId, ...inTenant(tenantId) },
    include: {
      refunds: { orderBy: { createdAt: "desc" } },
      booking: { select: { id: true, startsAt: true, status: true, paymentStatus: true, user: { select: { name: true } }, guestName: true, resource: { select: { name: true } } } },
      eventGuest: { select: { name: true, event: { select: { id: true, title: true, startsAt: true } } } },
      feeInvoice: { select: { id: true, number: true, status: true, memberName: true, categoryName: true, year: true, runId: true, membershipId: true, run: { select: { title: true } } } },
    },
  });
}
