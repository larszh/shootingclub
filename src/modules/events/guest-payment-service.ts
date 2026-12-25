import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { appUrl } from "@/lib/mail";
import { formatMoney } from "@/lib/money";
import { formatMoneyLocale, getT } from "@/lib/i18n/core";
import { notify, tenantUserIdsWithRole } from "@/lib/notify";
import { getActiveProvider, listEnabledProviderKeys, type PaymentProviderKey } from "@/lib/payments";
import { PENDING_STALE_MINUTES } from "@/lib/payments/logic";
import { beginCheckout, refreshPaymentStatus } from "@/lib/payments/settle";
import { refundPayment, type Actor, type RefundOutcome } from "@/lib/payments/refund";
import { guestBalance, planGuestRefund, type GuestBalance } from "./guest-payment";
import { guestManagePath } from "./public";

type Tx = Prisma.TransactionClient;

export const guestMoneySelect = {
  status: true, persons: true, unitPriceCents: true, currency: true,
  payments: { select: { id: true, status: true, amountCents: true, refundedCents: true, refunds: { select: { status: true, amountCents: true } } }, orderBy: { createdAt: "asc" } },
  cash: { select: { amountCents: true } },
} satisfies Prisma.EventGuestSelect;

/** Zeile sperren und den festgeschriebenen Stand lesen. null = gibt es nicht. */
export async function lockGuestBalance(tx: Tx, guestId: string): Promise<{ status: string; currency: string; balance: GuestBalance } | null> {
  const [row] = await tx.$queryRaw<{ eventId: string; status: string; persons: number; unitPriceCents: number | null; currency: string }[]>`
    SELECT eventId, status, persons, unitPriceCents, currency FROM \`EventGuest\` WHERE id = ${guestId} FOR UPDATE`;
  if (!row) return null;
  // Ebenfalls sperrend: Ein gewöhnliches Lesen sähe eine eben verbuchte zweite Zahlung nicht.
  const payments = await tx.$queryRaw<{ status: string; amountCents: number; refundedCents: number }[]>`SELECT status, amountCents, refundedCents FROM \`Payment\` WHERE eventGuestId = ${guestId} FOR UPDATE`;
  const cash = await tx.$queryRaw<{ amountCents: number }[]>`SELECT amountCents FROM \`EventGuestCash\` WHERE guestId = ${guestId} FOR UPDATE`;
  // Den Anlass nicht sperren: An- und Abmeldungen sperren ihn vor der Person, umgekehrt gäbe es Verklemmungen.
  const event = await tx.event.findUnique({ where: { id: row.eventId }, select: { isCancelled: true } });
  return {
    status: row.status, currency: row.currency,
    balance: guestBalance({ status: row.status, persons: row.persons, unitPriceCents: row.unitPriceCents, payments: payments.map((p) => ({ ...p, refunds: [] })), cash }, !!event?.isCancelled),
  };
}

export async function eventCurrency(tenantId: string): Promise<string> {
  return (await db.billingProfile.findUnique({ where: { tenantId }, select: { currency: true } }))?.currency ?? "CHF";
}

/** Anbieter für Anlässe: der für Rechnungen gewählte, sonst der für Reservationen, sonst irgendein eingeschalteter. */
export async function getEventProviderKey(tenantId: string): Promise<PaymentProviderKey | null> {
  const [enabled, billing, bookings] = await Promise.all([
    listEnabledProviderKeys(tenantId),
    db.billingProfile.findUnique({ where: { tenantId }, select: { onlineFeeProvider: true } }),
    db.bookingSettings.findUnique({ where: { tenantId }, select: { onlineProvider: true } }),
  ]);
  return [billing?.onlineFeeProvider, bookings?.onlineProvider].map((k) => enabled.find((e) => e === k)).find(Boolean) ?? enabled[0] ?? null;
}

export type GuestPayStart = { ok: true; redirectUrl: string } | { ok: false; code: "nothingOpen" | "alreadyPaid" | "notAvailable" | "provider" };

/** Checkout für den offenen Betrag einer Anmeldung starten. */
export async function startGuestPayment(g: { id: string; manageToken: string }): Promise<GuestPayStart> {
  // Doppelzahlung vermeiden: eine gerade bezahlte, noch nicht verbuchte Zahlung zuerst prüfen.
  if ((await refreshGuestPayment(g.id)) === "PAID") return { ok: false, code: "alreadyPaid" };
  const guest = await db.eventGuest.findUnique({ where: { id: g.id }, select: { ...guestMoneySelect, tenantId: true, email: true, event: { select: { title: true, isCancelled: true } }, tenant: { select: { name: true } } } });
  if (!guest) return { ok: false, code: "nothingOpen" };
  const { openCents } = guestBalance(guest, guest.event.isCancelled);
  if (openCents <= 0) return { ok: false, code: "nothingOpen" };
  const provider = await getActiveProvider(guest.tenantId, await getEventProviderKey(guest.tenantId));
  if (!provider) return { ok: false, code: "notAvailable" };
  const back = appUrl(guestManagePath(g.manageToken));
  try {
    const { redirectUrl, paymentData } = await beginCheckout(provider, { kind: "EVENT_GUEST", eventGuestId: g.id }, {
      tenantId: guest.tenantId, amountCents: openCents, currency: guest.currency, reference: g.id,
      description: `${guest.event.title} · ${guest.tenant.name}`,
      successUrl: `${back}?pay=done`, failedUrl: `${back}?pay=done`, cancelUrl: `${back}?pay=cancelled`,
      customerEmail: guest.email ?? undefined, metadata: { eventGuestId: g.id },
    });
    await db.payment.create({ data: paymentData });
    return { ok: true, redirectUrl };
  } catch (e) {
    console.error("Checkout (Anlass) fehlgeschlagen:", e instanceof Error ? e.message : e);
    return { ok: false, code: "provider" };
  }
}

export type GuestPayState = "PAID" | "PENDING" | "FAILED" | "REVIEW" | null;

/** Schon bezahlt oder gerade beim Bezahlen? Dann nie löschen: Zahlungen gehören zur Buchhaltung und verschwänden mit dem Anlass. */
export async function eventsHaveGuestMoney(eventIds: string[]): Promise<boolean> {
  if (!eventIds.length) return false;
  const recent = new Date(Date.now() - PENDING_STALE_MINUTES * 60_000);
  return (await db.eventGuest.count({
    where: { eventId: { in: eventIds }, OR: [{ payments: { some: { OR: [{ status: { in: ["PAID", "REFUNDED"] } }, { status: "PENDING", createdAt: { gte: recent } }] } } }, { cash: { some: {} } }] },
  })) > 0;
}

/** Aktueller Stand, nach einer eben geprüften Zahlung neu gelesen. */
export async function getGuestBalance(guestId: string): Promise<GuestBalance | null> {
  const g = await db.eventGuest.findUnique({ where: { id: guestId }, select: { ...guestMoneySelect, event: { select: { isCancelled: true } } } });
  return g ? guestBalance(g, g.event.isCancelled) : null;
}

/** Letzte laufende Online-Zahlung beim Anbieter prüfen und verbuchen. null = keine laufende. */
export async function refreshGuestPayment(guestId: string): Promise<GuestPayState> {
  const p = await db.payment.findFirst({
    where: { eventGuestId: guestId, status: "PENDING", createdAt: { gte: new Date(Date.now() - PENDING_STALE_MINUTES * 60_000) } },
    orderBy: { createdAt: "desc" }, select: { id: true },
  });
  if (!p) return null;
  const r = await refreshPaymentStatus(p.id);
  return r.needsReview ? "REVIEW" : r.status;
}

// ---------------------------------------------------------------------------
// Verwaltung
// ---------------------------------------------------------------------------

/** Offenen Betrag bar kassiert. Liefert den Betrag, 0 = nichts (mehr) offen. */
export async function takeGuestCash(guestId: string, tenantId: string, actor: Actor): Promise<number> {
  const res = await db.$transaction(async (tx) => {
    const cur = await lockGuestBalance(tx, guestId);
    if (!cur || cur.balance.openCents <= 0) return null;
    await tx.eventGuestCash.create({ data: { guestId, amountCents: cur.balance.openCents, createdById: actor.id, createdByName: actor.name.slice(0, 191) } });
    return { cents: cur.balance.openCents, currency: cur.currency };
  });
  if (!res) return 0;
  await audit({ tenantId, actorId: actor.id, actorName: actor.name, action: "event.guest.cash", entity: "EventGuest", entityId: guestId, detail: formatMoney(res.cents, res.currency) });
  return res.cents;
}

/** Bargeld zurückgeben: was zu viel ist, sonst (falsch erfasst) alles Bare. */
export async function returnGuestCash(guestId: string, tenantId: string, actor: Actor): Promise<number> {
  const res = await db.$transaction(async (tx) => {
    const cur = await lockGuestBalance(tx, guestId);
    if (!cur) return null;
    const b = cur.balance;
    // Ist nur online zu viel bezahlt, bleibt das Bargeld: zuerst das andere klären
    const cents = b.surplusCents > 0 ? b.surplusCashCents : b.cashCents;
    if (cents <= 0) return null;
    await tx.eventGuestCash.create({ data: { guestId, amountCents: -cents, createdById: actor.id, createdByName: actor.name.slice(0, 191) } });
    return { cents, currency: cur.currency };
  });
  if (!res) return 0;
  await audit({ tenantId, actorId: actor.id, actorName: actor.name, action: "event.guest.cash_return", entity: "EventGuest", entityId: guestId, detail: formatMoney(res.cents, res.currency) });
  return res.cents;
}

/** Zu viel online Bezahltes über den Anbieter zurückzahlen. */
export async function refundGuestOnline(guestId: string, tenantId: string, actor: Actor): Promise<{ cents: number; failure: Extract<RefundOutcome, { ok: false }> | null }> {
  const g = await db.eventGuest.findFirst({ where: { id: guestId, tenantId }, select: { ...guestMoneySelect, event: { select: { isCancelled: true } } } });
  if (!g) return { cents: 0, failure: { ok: false, code: "notFound" } };
  const b = guestBalance(g, g.event.isCancelled);
  const plan = planGuestRefund(g.payments, b.surplusOnlineCents);
  if (!plan.length) return { cents: 0, failure: { ok: false, code: b.surplusOnlineCents > 0 ? "open" : "notPaid" } };
  let cents = 0;
  for (const x of plan) {
    const res = await refundPayment({ tenantId, ...x, reason: g.event.isCancelled ? "Anlass abgesagt" : g.status === "CANCELLED" ? "Abgemeldet" : "Zu viel bezahlt", actor,
      // Zwei Klicks gleichzeitig oder inzwischen wieder angemeldet: nur erstatten, was jetzt noch zu viel ist
      check: async (tx) => ((await lockGuestBalance(tx, guestId))?.balance.surplusOnlineCents ?? 0) >= x.amountCents,
    });
    if (!res.ok) return { cents, failure: res };
    cents += x.amountCents;
  }
  return { cents, failure: null };
}

/** Verwaltung: Jemand hat sich abgemeldet oder Plätze abgegeben, das Geld liegt noch beim Verein. Wirft nie. */
export async function notifyGuestSurplus(guestId: string): Promise<void> {
  try {
    const g = await db.eventGuest.findUnique({ where: { id: guestId }, select: { ...guestMoneySelect, name: true, tenantId: true, updatedAt: true, event: { select: { id: true, title: true, isCancelled: true } } } });
    if (!g) return;
    const { surplusCents } = guestBalance(g, g.event.isCancelled);
    if (surplusCents <= 0) return;
    const userIds = await tenantUserIdsWithRole(g.tenantId, ["OWNER", "ADMIN"]);
    if (!userIds.length) return;
    const vars = { name: g.name, title: g.event.title };
    const localeVars = (locale: string) => ({ amount: formatMoneyLocale(surplusCents, locale, g.currency) });
    const de = getT("de");
    await notify({
      tenantId: g.tenantId, userIds, topic: "reminders",
      title: de("club.gpay.notify.title"), body: de("club.gpay.notify.body", { ...vars, ...localeVars("de") }),
      url: `/events/${g.event.id}`, tag: `guest-surplus:${guestId}`, dedupeKey: `guest-surplus:${guestId}:${g.updatedAt.getTime()}:${surplusCents}`,
      i18n: { title: "club.gpay.notify.title", body: "club.gpay.notify.body", vars, localeVars },
    });
  } catch (e) {
    console.error("Mitteilung offene Rückzahlung:", (e as Error).message);
  }
}
