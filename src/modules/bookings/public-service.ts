import "server-only";
import { randomBytes } from "node:crypto";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { appUrl, enqueueMail, renderMail } from "@/lib/mail";
import { getT, normalizeLocale, type Locale, type TFunction } from "@/lib/i18n";
import { formatDateTime, formatMoneyLocale } from "@/lib/i18n/core";
import { notify, tenantUserIdsWithRole } from "@/lib/notify";
import { listEnabledProviderKeys, type PaymentProviderKey } from "@/lib/payments";
import type { Actor } from "@/lib/payments/refund";
import { isTokenLike, retentionCutoff } from "@/modules/events/public";
import { checkBookingWindow } from "@/modules/range/booking-window";
import { guestMayCancel } from "@/modules/sharing/logic";
import { tenantModuleEnabled } from "@/modules/sharing/queries";
import type { SlotSource } from "@/modules/sharing/service";
import { cancelBooking, type CancelResult } from "./cancel";
import { createBookingIfFree } from "./create";
import { GUEST_OPEN_MAX, guestBookingPath, guestPayChoices, payDeadline, type GuestPay } from "./guest";
import { formatDateL, formatTimeRangeL, slotReasonLabel } from "./i18n";
import { maxPersonsFor, personsSuffix, planRequest, priceIncreased, quoteWithRules } from "./pricing";
import { loadActivePriceRules } from "./price-rule-queries";
import { expireUnpaidOnlineBookings, getBookingSettings, getSlotsForDay, listResources, type BookingSettingsView } from "./queries";

const newManageToken = () => randomBytes(24).toString("base64url");
export const newPublicBookingToken = () => randomBytes(12).toString("base64url");

const tenantSelect = { id: true, name: true, city: true, logoPath: true, brandColor: true, brandColor2: true, defaultLocale: true, website: true, replyToEmail: true, updatedAt: true, deletedAt: true } as const;

// ---------------------------------------------------------------------------
// Öffentlicher Link
// ---------------------------------------------------------------------------

/** Anbieter für Reservationen ohne Konto: der für Reservationen gewählte, sonst irgendein eingeschalteter. */
export async function guestProviderKey(tenantId: string, preferred: string): Promise<PaymentProviderKey | null> {
  const enabled = await listEnabledProviderKeys(tenantId);
  return enabled.find((k) => k === preferred) ?? enabled[0] ?? null;
}

/** Verein, Regeln und buchbare Anlagen zum öffentlichen Link; null, wenn der Link nicht (mehr) gilt. */
export const findPublicBooking = cache(async (token: string) => {
  if (!isTokenLike(token)) return null;
  const s = await db.bookingSettings.findUnique({ where: { guestToken: token }, select: { guestEnabled: true, tenant: { select: tenantSelect } } });
  if (!s?.guestEnabled || s.tenant.deletedAt || !(await tenantModuleEnabled(s.tenant.id, "bookings"))) return null;
  const [settings, resources, hasRange] = await Promise.all([getBookingSettings(s.tenant.id), listResources(s.tenant.id), tenantModuleEnabled(s.tenant.id, "range")]);
  const providerKey = settings.guestOnline ? await guestProviderKey(s.tenant.id, settings.onlineProvider) : null;
  return {
    tenant: s.tenant, settings, hasRange, providerKey,
    resources: resources.filter((r) => r.guestBookable),
    approval: settings.approvalRequired || settings.guestApproval,
    pay: guestPayChoices(settings, !!providerKey),
  };
});
export type PublicBooking = NonNullable<Awaited<ReturnType<typeof findPublicBooking>>>;

/** Anlage für guestSlots; null, wenn sie nicht ohne Konto buchbar ist. */
export function publicSlotSource(p: PublicBooking, resourceId: string): SlotSource | null {
  const resource = p.resources.find((r) => r.id === resourceId);
  return resource ? { resource, settings: p.settings, owner: p.tenant, ownerHasRange: p.hasRange, priceFactorPercent: 100 } : null;
}

export type GuestBookingInput = {
  resourceId: string; date: string; time: string; durationMinutes: number; persons: number;
  name: string; email: string; phone?: string; note?: string; paymentMethod?: string; expectedTotalCents?: number;
};

/** Reservation ohne Konto anlegen und alle informieren. Fehler als fertiger Text in der Sprache von `t`. */
export async function createPublicBooking(p: PublicBooking, input: GuestBookingInput, locale: Locale, t: TFunction): Promise<{ ok: true; manageToken: string } | { ok: false; error: string }> {
  const { settings, tenant } = p;
  const no = (key: string, vars?: Record<string, string | number>) => ({ ok: false as const, error: t(key, vars) });
  const resource = p.resources.find((r) => r.id === input.resourceId);
  if (!resource) return no("bookings.err.resourceUnavailable");
  const option = (resource.durationOptions ?? settings.durationOptions).find((o) => o.minutes === input.durationMinutes);
  if (!option) return no("bookings.err.durationUnavailable");
  const max = maxPersonsFor(resource, settings);
  if (input.persons > max) return no(max === 1 ? "bookings.err.maxPersonsOne" : "bookings.err.maxPersonsMany", { max });
  const plan = planRequest(option, resource, settings, input.persons);

  await expireUnpaidOnlineBookings(tenant.id);
  const query = { tenantId: tenant.id, resource, settings, date: input.date, time: input.time, durationMinutes: input.durationMinutes, requestedUnits: plan.units };
  const slot = (await getSlotsForDay(tenant.id, resource, settings, input.date, input.durationMinutes, { requestedUnits: plan.units })).find((s) => s.time === input.time);
  if (!slot) return no("bookings.err.outsideOpening");
  if (!slot.available) return no("bookings.err.slotUnavailable", { reason: slotReasonLabel(slot.reason, t) });
  if (p.hasRange) {
    const check = await checkBookingWindow(tenant.id, resource.id, slot.startsAt, slot.endsAt);
    if (!check.ok) return no("bookings.err.outsideWindow", { allowed: check.allowed });
  }

  const manageToken = newManageToken();
  const status = p.approval ? "PENDING" : "CONFIRMED";
  const result = await createBookingIfFree(query, async (client) => {
    // Damit niemand mit einer Adresse den ganzen Stand belegt
    const open = await client.booking.count({ where: { tenantId: tenant.id, guestEmail: input.email, status: { in: ["PENDING", "CONFIRMED"] }, endsAt: { gt: new Date() } } });
    if (open >= GUEST_OPEN_MAX) return { error: t("club.gbook.err.tooManyOpen", { n: GUEST_OPEN_MAX, club: tenant.name }) };
    const quote = quoteWithRules(option, { resourceId: resource.id, startsAt: slot.startsAt, persons: plan.persons, booker: { kind: "GUEST" } }, settings, await loadActivePriceRules(tenant.id, client));
    if (priceIncreased(input.expectedTotalCents, quote.totalCents)) return { error: t("bookings.rules.changed", { price: formatMoneyLocale(quote.totalCents, locale, settings.currency) }) };
    let paymentMethod: GuestPay | "NONE" = "NONE";
    if (quote.totalCents > 0) {
      if (!p.pay.length) return { error: t("club.gbook.err.noPayment", { club: tenant.name }) };
      const chosen = p.pay.find((x) => x === input.paymentMethod) ?? (p.pay.length === 1 ? p.pay[0] : undefined);
      if (!chosen) return { error: t("bookings.err.choosePayment") };
      paymentMethod = chosen;
    }
    return {
      data: {
        tenantId: tenant.id, resourceId: resource.id, userId: null,
        guestName: input.name, guestEmail: input.email, guestPhone: input.phone ?? null, guestLocale: locale, guestToken: manageToken,
        startsAt: slot.startsAt, endsAt: slot.endsAt, durationMinutes: input.durationMinutes,
        persons: plan.persons, units: plan.units, isFlatRate: plan.isFlatRate, status, paymentMethod,
        paymentStatus: paymentMethod === "NONE" ? "NOT_REQUIRED" : "UNPAID",
        basePriceCents: quote.basePriceCents, priceRuleLabel: quote.priceRuleLabel, discountCents: quote.discountCents, discountReason: quote.discountReason,
        totalCents: quote.totalCents, currency: settings.currency, note: input.note ?? null,
        confirmedAt: status === "CONFIRMED" ? new Date() : null,
      },
    };
  });
  if (!result.ok) return { ok: false, error: result.error ?? t("bookings.err.slotTaken") };
  const { booking } = result;
  await mailBookingGuest(booking.id, status === "PENDING" ? "pending" : "confirm");
  if (status === "PENDING") {
    // Dynamischer Import: notify verschickt selbst Mails über dieses Modul.
    void import("./notify").then((m) => m.notifyBooking(booking.id, "pending", GUEST_ACTOR)).catch((e) => console.error("Mitteilung Anfrage ohne Konto:", (e as Error).message));
  } else if (booking.paymentMethod !== "ONLINE") void notifyClub(booking.id, "new");
  return { ok: true, manageToken };
}

/** Handelnde Person ohne Konto. Ohne Namen: Er würde im Protokoll stehen bleiben, wenn die Angaben gelöscht werden. */
const GUEST_ACTOR: Actor = { id: null, name: "Gast ohne Konto" };

// ---------------------------------------------------------------------------
// Persönlicher Link
// ---------------------------------------------------------------------------

/** Reservation zum persönlichen Link, immer frisch gelesen (z.B. nach einer eben geprüften Zahlung). */
export async function loadGuestBooking(manageToken: string) {
  if (!isTokenLike(manageToken)) return null;
  const b = await db.booking.findUnique({
    where: { guestToken: manageToken },
    include: { resource: { select: { name: true, kind: true } }, tenant: { select: tenantSelect }, payments: { select: { status: true, amountCents: true, refunds: { select: { status: true, amountCents: true } } } } },
  });
  if (!b || b.guestAnonymizedAt || b.tenant.deletedAt) return null;
  return b;
}
export const findGuestBooking = cache(loadGuestBooking);
export type GuestBooking = NonNullable<Awaited<ReturnType<typeof loadGuestBooking>>>;

export type GuestCancelResult = { ok: false; code: "ended" } | { ok: false; code: "deadline"; hours: number } | Extract<CancelResult, { ok: true }>;

export async function cancelGuestBooking(b: { id: string; tenantId: string; status: string; startsAt: Date }): Promise<GuestCancelResult> {
  if (!["PENDING", "CONFIRMED"].includes(b.status)) return { ok: false, code: "ended" };
  const settings = await getBookingSettings(b.tenantId);
  if (!guestMayCancel(b, settings.cancellationHours).ok) return { ok: false, code: "deadline", hours: settings.cancellationHours };
  const res = await cancelBooking(b.id, GUEST_ACTOR, { refund: settings.autoRefund });
  if (!res.ok) return { ok: false, code: "ended" };
  await audit({ tenantId: b.tenantId, actorId: null, actorName: GUEST_ACTOR.name, action: "booking.guest.cancel", entity: "Booking", entityId: b.id });
  await mailBookingGuest(b.id, "selfCancelled");
  // Bezahlt und noch nicht zurück: Dafür schickt cancelBooking schon eine eigene Mitteilung
  if (res.refund !== "open") void notifyClub(b.id, "cancelled");
  return res;
}

export type GuestPayStart = { ok: true; redirectUrl: string } | { ok: false; code: "expired" | "alreadyPaid" | "notAvailable" } | { ok: false; code: "provider"; error: string };

export async function startGuestBookingPayment(manageToken: string, locale: Locale): Promise<GuestPayStart> {
  const head = await db.booking.findUnique({ where: { guestToken: manageToken }, select: { id: true, tenantId: true } });
  if (!head) return { ok: false, code: "expired" };
  const { startOnlinePayment, verifyBookingPayment } = await import("./payment-flow");
  // Doppelzahlung vermeiden: eine gerade bezahlte, noch nicht verbuchte Zahlung zuerst prüfen.
  if ((await verifyBookingPayment(head.id)).status === "PAID") return { ok: false, code: "alreadyPaid" };
  await expireUnpaidOnlineBookings(head.tenantId);
  const b = await db.booking.findUniqueOrThrow({ where: { id: head.id } });
  if (!payDeadline(b)) return { ok: false, code: "expired" };
  const settings = await getBookingSettings(b.tenantId);
  const providerKey = await guestProviderKey(b.tenantId, settings.onlineProvider);
  if (!providerKey) return { ok: false, code: "notAvailable" };
  const back = appUrl(guestBookingPath(manageToken));
  const res = await startOnlinePayment(b, b.guestEmail ?? undefined, locale, { providerKey, successUrl: `${back}?pay=done`, cancelUrl: `${back}?pay=cancelled` });
  return res.ok ? res : { ok: false, code: "provider", error: res.error };
}

/** Nach dem Verbuchen der Online-Zahlung: Bestätigung an die Person, ohne Freigabe auch Mitteilung an den Verein. */
export async function guestBookingPaid(bookingId: string): Promise<void> {
  await mailBookingGuest(bookingId, "paid", { dedupeKey: `booking-guest-paid:${bookingId}` });
  await notifyClub(bookingId, "new");
}

/** Verwaltung: neue Reservation ohne Freigabe bzw. Absage. Wirft nie. */
async function notifyClub(bookingId: string, kind: "new" | "cancelled"): Promise<void> {
  try {
    const b = await db.booking.findUnique({ where: { id: bookingId }, select: { tenantId: true, startsAt: true, createdAt: true, confirmedAt: true, payBy: true, guestName: true, resource: { select: { name: true } } } });
    // Nach einer Freigabe (payBy) weiss der Verein schon von der Reservation
    if (!b || (kind === "new" && b.payBy)) return;
    const userIds = await tenantUserIdsWithRole(b.tenantId, ["OWNER", "ADMIN"]);
    if (!userIds.length) return;
    const vars = { name: b.guestName ?? "", resource: b.resource.name };
    const localeVars = (locale: string) => ({ date: formatDateTime(b.startsAt, locale) });
    const de = getT("de");
    const title = `club.gbook.notify.${kind}.title`;
    const body = `club.gbook.notify.${kind}.body`;
    await notify({
      tenantId: b.tenantId, userIds, topic: "bookings",
      title: de(title), body: de(body, { ...vars, ...localeVars("de") }),
      url: `/bookings/${bookingId}`, tag: `booking:${bookingId}`, dedupeKey: `booking-guest-${kind}:${bookingId}`,
      i18n: { title, body, vars, localeVars },
    });
  } catch (e) {
    console.error("Mitteilung Reservation ohne Konto:", (e as Error).message);
  }
}

// ---------------------------------------------------------------------------
// Mails
// ---------------------------------------------------------------------------

export type BookingGuestMail = "pending" | "confirm" | "paid" | "rejected" | "cancelled" | "selfCancelled" | "expired" | "refunded" | "reminder";

/** «Dienstag, 5. Januar 2027, 18:00–19:00» */
export function guestWhen(b: { startsAt: Date; endsAt: Date }, locale: Locale) {
  return `${formatDateL(b.startsAt, locale, { weekday: "long" })}, ${formatTimeRangeL(b.startsAt, b.endsAt, locale)}`;
}

/** Mail an eine Person ohne Konto in ihrer Sprache. Wirft nie. `amountCents`: nur bei Rückzahlung. */
export async function mailBookingGuest(bookingId: string, kind: BookingGuestMail, opts: { dedupeKey?: string; amountCents?: number } = {}): Promise<boolean> {
  try {
    const b = await db.booking.findUnique({ where: { id: bookingId }, include: { resource: { select: { name: true } }, tenant: { select: tenantSelect } } });
    if (!b?.guestEmail || !b.guestToken || b.tenant.deletedAt) return false;
    if (kind === "expired" && b.status !== "CANCELLED") return false;
    const settings: BookingSettingsView = await getBookingSettings(b.tenantId);
    const locale = normalizeLocale(b.guestLocale);
    const t = getT(locale);
    const deadline = kind === "confirm" ? payDeadline(b) : null;
    // Zugesagt, aber noch online zu bezahlen: eigener Text mit Frist
    const text = deadline ? "pay" : kind;
    const money = (cents: number) => formatMoneyLocale(cents, locale, b.currency);
    const vars = {
      club: b.tenant.name, resource: b.resource.name, date: formatDateTime(b.startsAt, locale),
      amount: money(opts.amountCents ?? b.totalCents), deadline: deadline ? formatDateTime(deadline, locale) : "",
    };
    const cost = !b.totalCents ? null
      : b.status === "PENDING" ? t(b.paymentMethod === "ONLINE" ? "club.gbook.mail.costOnlineLater" : "club.gbook.mail.costOnsite", vars)
        : b.status === "CONFIRMED" ? (kind === "paid" ? null : b.paymentStatus === "PAID" ? t("club.gbook.mail.costPaid", vars) : t(deadline ? "club.gbook.mail.costOpen" : "club.gbook.mail.costOnsite", vars))
          : (kind === "cancelled" || kind === "selfCancelled") && b.paymentStatus === "PAID" ? t("club.gbook.mail.costBack", vars) : null;
    const facts = [b.resource.name, guestWhen(b, locale), personsSuffix(b, t)].filter(Boolean).join("\n");
    const reason = kind === "rejected" && b.adminNote ? t("club.gbook.mail.reason", { reason: b.adminNote }) : null;
    const active = b.status === "PENDING" || b.status === "CONFIRMED";
    const info = b.status === "CONFIRMED" && kind !== "refunded" ? settings.guestInfo : null;
    const { html, text: plain } = renderMail({
      locale,
      title: t(`club.gbook.mail.${text}.title`, vars),
      paragraphs: [`${t("mail.greeting", { name: b.guestName ?? "" })},`, t(`club.gbook.mail.${text}.text`, vars), facts, ...[reason, cost, info].filter((x): x is string => !!x), ...(active && !deadline ? [t("club.gbook.mail.manage")] : [])],
      button: active ? { label: t(deadline ? "club.gpay.pay" : "club.gbook.mail.button"), url: appUrl(guestBookingPath(b.guestToken)) } : undefined,
      footer: t("club.gbook.mail.footer", vars),
      tenantName: b.tenant.name,
      accent: b.tenant.brandColor ?? undefined,
    });
    const row = await enqueueMail({ tenantId: b.tenantId, kind: "booking-guest", to: b.guestEmail, toName: b.guestName ?? undefined, subject: t(`club.gbook.mail.${text}.subject`, vars).slice(0, 180), text: plain, html, dedupeKey: opts.dedupeKey });
    return row !== null;
  } catch (e) {
    console.error("[reservationen] Mail an Person ohne Konto fehlgeschlagen:", e instanceof Error ? e.message : e);
    return false;
  }
}

/**
 * Name, Kontaktangaben, Bemerkung und Link 90 Tage nach dem Termin löschen; Zeit und Betrag bleiben.
 * Ausnahme: Es liegt noch Geld beim Verein, das zurückgehört.
 */
export async function anonymizeOldBookingGuests(now: Date = new Date()): Promise<number> {
  const where: Prisma.BookingWhereInput = { guestToken: { not: null }, guestAnonymizedAt: null, endsAt: { lt: retentionCutoff(now) }, NOT: { status: { in: ["CANCELLED", "REJECTED"] }, paymentStatus: "PAID" } };
  const res = await db.booking.updateMany({ where, data: { guestName: null, guestEmail: null, guestPhone: null, guestToken: null, note: null, guestAnonymizedAt: now } });
  return res.count;
}
