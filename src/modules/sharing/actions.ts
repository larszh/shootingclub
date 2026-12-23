"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireModule, requirePermission } from "@/lib/tenant";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { THROTTLE, clientIp, throttle } from "@/lib/auth";
import { notify, tenantUserIdsWithRole } from "@/lib/notify";
import { getRequestLocale, getT, type TFunction } from "@/lib/i18n";
import { slotReasonLabel } from "@/modules/bookings/i18n";
import { checkBookingWindow } from "@/modules/range/booking-window";
import { expireUnpaidOnlineBookings, getSlotsForDay } from "@/modules/bookings/queries";
import { formatMoney } from "@/lib/money";
import { maxPersonsFor, planRequest, priceIncreased, quoteWithRules } from "@/modules/bookings/pricing";
import { loadActivePriceRules } from "@/modules/bookings/price-rule-queries";
import { expectedTotalSchema, isCalendarDate, PERSONS_LIMIT } from "@/modules/bookings/types";
import { createBookingIfFree } from "@/modules/bookings/create";
import { ensureInvoiceForBooking } from "@/modules/bookings/invoice";
import { notifyBooking } from "@/modules/bookings/notify";
import type { SlotsResult } from "@/modules/bookings/slot-actions";
import { applyPriceFactor, partnerLookupKeys, partnerRateLabel, PRICE_FACTOR_MAX, PRICE_FACTOR_MIN } from "./logic";
import { resolveGuestShare, tenantModuleEnabled } from "./queries";
import { guestSlots } from "./service";

/** Verwaltung des Eigentümers mit aktivem Modul «Reservationen». */
async function requireBookingsAdmin() {
  const ctx = await requirePermission("tenant.manage");
  if (!ctx.hasModule("bookings")) redirect("/?module=bookings");
  return ctx;
}

const tr = async (): Promise<TFunction> => getT(await getRequestLocale());

/** Zusatz «(Tarif 120 %)» in der Sprache des Empfängers (leer bei 100 %). */
function rateSuffix(locale: string, percent: number) {
  return percent !== 100 ? getT(locale)("misc.share.rateSuffix", { percent }) : "";
}

function revalidateShares(resourceId: string) {
  revalidatePath("/admin/bookings/resources");
  revalidatePath(`/admin/bookings/resources/${resourceId}`);
  revalidatePath("/bookings");
}

// ---------------------------------------------------------------------------
// Eigentümer: Ressource mit Partnerverein teilen
// ---------------------------------------------------------------------------

const shareSchema = z.object({
  resourceId: z.string().min(1).max(40),
  partner: z.string().trim().min(2, "misc.share.v.partner").max(64, "misc.share.partnerFormat"),
  canBook: z.boolean(),
  priceFactorPercent: z.coerce.number({ message: "misc.share.v.factorInt" }).int("misc.share.v.factorInt").min(PRICE_FACTOR_MIN, "misc.share.v.factorMin").max(PRICE_FACTOR_MAX, "misc.share.v.factorMax"),
  note: z.string().trim().max(191).optional(),
});

/** Freigabe anlegen oder (gleicher Partnerverein) aktualisieren. */
export async function saveResourceShareAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const ctx = await requireBookingsAdmin();
  const t = await tr();
  const parsed = shareSchema.safeParse({
    resourceId: formData.get("resourceId"),
    partner: formData.get("partner") ?? "",
    canBook: formData.get("canBook") === "on",
    priceFactorPercent: formData.get("priceFactorPercent") || 100,
    note: formData.get("note") || undefined,
  });
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message;
    return fail(msg?.startsWith("misc.") ? t(msg, { min: PRICE_FACTOR_MIN, max: PRICE_FACTOR_MAX }) : t("misc.share.v.invalid"));
  }
  const { resourceId, partner, canBook, priceFactorPercent, note } = parsed.data;

  const resource = await db.resource.findUnique({ where: { id: resourceId }, select: { id: true, tenantId: true, name: true } });
  if (!resource || resource.tenantId !== ctx.tenant.id) return fail(t("misc.share.resourceNotFound"));
  const keys = partnerLookupKeys(partner);
  if (!keys) return fail(t("misc.share.partnerFormat"));
  // Die Suche akzeptiert Beitrittscodes: gleiches Budget wie beim Beitreten, damit sich Codes nicht durchprobieren lassen.
  const limited =
    throttle(`share-partner-user:${ctx.user.id}`, THROTTLE.joinCode.limit, THROTTLE.joinCode.windowMs) ??
    throttle(`share-partner-tenant:${ctx.tenant.id}`, THROTTLE.joinCode.limit, THROTTLE.joinCode.windowMs) ??
    throttle(`share-partner-ip:${await clientIp()}`, THROTTLE.joinCode.limit, THROTTLE.joinCode.windowMs);
  if (limited) return fail(limited);
  const guest = await db.tenant.findFirst({
    where: { deletedAt: null, OR: [{ slug: keys.slug }, { joinCode: keys.joinCode }, { joinCode: keys.joinCodeRaw }] },
    select: { id: true, name: true },
  });
  if (!guest) return fail(t("misc.share.partnerNotFound"));
  if (guest.id === ctx.tenant.id) return fail(t("misc.share.ownClub"));
  const guestHasBookings = await tenantModuleEnabled(guest.id, "bookings");

  const existing = await db.resourceShare.findUnique({ where: { resourceId_guestTenantId: { resourceId, guestTenantId: guest.id } } });
  const data = { canBook, priceFactorPercent, note: note ?? null };
  const share = existing
    ? await db.resourceShare.update({ where: { id: existing.id }, data })
    : await db.resourceShare.create({ data: { resourceId, guestTenantId: guest.id, ...data } });

  void audit({
    tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name,
    action: existing ? "booking.share.update" : "booking.share.create", entity: "ResourceShare", entityId: share.id,
    detail: `«${resource.name}» mit ${guest.name} · ${canBook ? "buchbar" : "pausiert"} · Tarif ${priceFactorPercent} %`,
  });
  if (!existing) {
    const admins = await tenantUserIdsWithRole(guest.id, ["OWNER", "ADMIN"]);
    const bodyKey = canBook && !guestHasBookings ? "misc.share.notify.created.moduleOff" : canBook ? "misc.share.notify.created.bookable" : "misc.share.notify.created.paused";
    const vars = { owner: ctx.tenant.name, resource: resource.name };
    const de = getT("de");
    void notify({
      tenantId: guest.id,
      userIds: admins,
      topic: "bookings",
      title: de("misc.share.notify.created.title"),
      body: de(bodyKey, { ...vars, rate: rateSuffix("de", priceFactorPercent) }),
      i18n: { title: "misc.share.notify.created.title", body: bodyKey, vars, localeVars: (locale) => ({ rate: rateSuffix(locale, priceFactorPercent) }) },
      url: canBook && !guestHasBookings ? "/admin" : "/bookings",
      tag: `share:${share.id}`,
      dedupeKey: `share-create:${share.id}`,
    }).catch(() => undefined);
  }
  revalidateShares(resourceId);
  const moduleHint = canBook && !guestHasBookings ? t("misc.share.moduleHint", { partner: guest.name }) : "";
  return ok(undefined, `${t(existing ? "misc.share.updated" : "misc.share.shared", { partner: guest.name })}${moduleHint}`);
}

/** Buchungen für einen Partnerverein pausieren oder wieder erlauben. */
export async function setShareCanBookAction(shareId: string, canBook: boolean): Promise<ActionResult> {
  const ctx = await requireBookingsAdmin();
  const t = await tr();
  if (typeof shareId !== "string" || shareId.length > 40) return fail(t("misc.share.notFound"));
  const share = await db.resourceShare.findUnique({ where: { id: shareId }, include: { resource: { select: { tenantId: true, name: true } }, guestTenant: { select: { name: true } } } });
  if (!share || share.resource.tenantId !== ctx.tenant.id) return fail(t("misc.share.notFound"));
  await db.resourceShare.update({ where: { id: shareId }, data: { canBook: !!canBook } });
  void audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: canBook ? "booking.share.resume" : "booking.share.pause", entity: "ResourceShare", entityId: shareId, detail: `«${share.resource.name}» · ${share.guestTenant.name}` });
  revalidateShares(share.resourceId);
  return ok(undefined, t(canBook ? "misc.share.resumed" : "misc.share.paused"));
}

/**
 * Freigabe entfernen. Bestehende Buchungen des Partnervereins bleiben gültig (Rechnung, Stornierung
 * durch das Mitglied); neue Buchungen sind nicht mehr möglich.
 */
export async function revokeResourceShareAction(shareId: string): Promise<ActionResult> {
  const ctx = await requireBookingsAdmin();
  const t = await tr();
  if (typeof shareId !== "string" || shareId.length > 40) return fail(t("misc.share.notFound"));
  const share = await db.resourceShare.findUnique({ where: { id: shareId }, include: { resource: { select: { tenantId: true, name: true } }, guestTenant: { select: { id: true, name: true, deletedAt: true } } } });
  if (!share || share.resource.tenantId !== ctx.tenant.id) return fail(t("misc.share.notFound"));
  await db.resourceShare.delete({ where: { id: shareId } });
  void audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "booking.share.revoke", entity: "ResourceShare", entityId: shareId, detail: `«${share.resource.name}» · ${share.guestTenant.name}` });
  if (!share.guestTenant.deletedAt) {
    const admins = await tenantUserIdsWithRole(share.guestTenant.id, ["OWNER", "ADMIN"]);
    void notify({
      tenantId: share.guestTenant.id,
      userIds: admins,
      topic: "bookings",
      title: getT("de")("misc.share.notify.revoked.title"),
      body: getT("de")("misc.share.notify.revoked.body", { owner: ctx.tenant.name, resource: share.resource.name }),
      i18n: { title: "misc.share.notify.revoked.title", body: "misc.share.notify.revoked.body", vars: { owner: ctx.tenant.name, resource: share.resource.name } },
      url: "/bookings",
      tag: `share:${shareId}`,
      dedupeKey: `share-revoke:${shareId}`,
    }).catch(() => undefined);
  }
  revalidateShares(share.resourceId);
  return ok(undefined, t("misc.share.removed"));
}

// ---------------------------------------------------------------------------
// Gast: freie Zeiten und Buchung auf einer Anlage eines Partnervereins
// ---------------------------------------------------------------------------

/** Freie Zeiten einer geteilten Ressource (nur mit gültiger Freigabe für den aktiven Verein). */
export async function fetchGuestSlotsAction(resourceId: string, dateStr: string, durationMinutes: number, persons = 1): Promise<SlotsResult> {
  const ctx = await requireModule("bookings");
  const t = await tr();
  const g = await resolveGuestShare(ctx, resourceId, t);
  if (!g.ok) return { slots: [], error: g.error };
  return guestSlots(g, dateStr, durationMinutes, persons, t);
}

const guestBookingSchema = z.object({
  resourceId: z.string().min(1).max(40),
  date: z.string().refine(isCalendarDate),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  durationMinutes: z.coerce.number().int().min(5).max(24 * 60),
  persons: z.coerce.number().int().min(1).max(PERSONS_LIMIT).default(1),
  note: z.string().trim().max(191).optional(),
  expectedTotalCents: expectedTotalSchema,
});

/**
 * Buchung durch ein Mitglied eines Partnervereins. Die Buchung gehört dem Eigentümer (tenantId),
 * userId = Gast, viaTenantId = aktiver Verein des Gastes. Es gelten die Regeln des Eigentümers;
 * bezahlt wird per Rechnung des Eigentümers (keine Online-Zahlung für Partnerbuchungen).
 * Bestätigte Buchungen erhalten sofort eine Bestätigung per E-Mail (wie eigene Buchungen),
 * Anfragen erst mit dem Entscheid der Verwaltung des Eigentümers.
 */
export async function createGuestBookingAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const ctx = await requireModule("bookings");
  const t = await tr();
  const parsed = guestBookingSchema.safeParse({
    resourceId: formData.get("resourceId"),
    date: formData.get("date"),
    time: formData.get("time"),
    durationMinutes: formData.get("durationMinutes"),
    persons: formData.get("persons") || undefined,
    note: formData.get("note") || undefined,
    expectedTotalCents: formData.get("expectedTotalCents") || undefined,
  });
  if (!parsed.success) return fail(t("misc.share.err.incomplete"));
  const { resourceId, date, time, durationMinutes, persons, note, expectedTotalCents } = parsed.data;

  const g = await resolveGuestShare(ctx, resourceId, t);
  if (!g.ok) return fail(g.error);
  const { resource, settings, owner } = g;
  const option = (resource.durationOptions ?? settings.durationOptions).find((o) => o.minutes === durationMinutes);
  if (!option) return fail(t("bookings.err.durationUnavailable"));
  const maxPersons = maxPersonsFor(resource, settings);
  if (persons > maxPersons) return fail(t(maxPersons === 1 ? "bookings.err.maxPersonsOne" : "bookings.err.maxPersonsMany", { max: maxPersons }));
  const plan = planRequest(option, resource, settings, persons);

  await expireUnpaidOnlineBookings(owner.id);
  const slots = await getSlotsForDay(owner.id, resource, settings, date, durationMinutes, { requestedUnits: plan.units });
  const slot = slots.find((s) => s.time === time);
  if (!slot) return fail(t("bookings.err.outsideOpening"));
  if (!slot.available) return fail(t("bookings.err.slotUnavailable", { reason: slotReasonLabel(slot.reason, t) }));
  if (g.ownerHasRange) {
    const check = await checkBookingWindow(owner.id, resourceId, slot.startsAt, slot.endsAt);
    if (!check.ok) return fail(t("bookings.err.outsideWindow", { allowed: check.allowed }));
  }

  const status = settings.approvalRequired ? "PENDING" : "CONFIRMED";
  const result = await createBookingIfFree({ tenantId: owner.id, resource, settings, date, time, durationMinutes, requestedUnits: plan.units }, async (client) => {
    const rules = await loadActivePriceRules(owner.id, client);
    const quote = applyPriceFactor(quoteWithRules(option, { resourceId, startsAt: slot.startsAt, persons: plan.persons, booker: { kind: "PARTNER" } }, settings, rules), g.priceFactorPercent);
    if (priceIncreased(expectedTotalCents, quote.totalCents)) return { error: t("bookings.rules.changed", { price: formatMoney(quote.totalCents, settings.currency) }) };
    let paymentMethod: "NONE" | "INVOICE" = "NONE";
    if (quote.totalCents > 0) {
      if (!settings.allowInvoice) return { error: t("misc.share.err.noInvoice", { owner: owner.name }) };
      paymentMethod = "INVOICE";
    }
    return {
      data: {
        tenantId: owner.id,
        resourceId,
        userId: ctx.user.id,
        viaTenantId: ctx.tenant.id,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        durationMinutes,
        persons: plan.persons,
        units: plan.units,
        isFlatRate: plan.isFlatRate,
        status,
        paymentMethod,
        paymentStatus: paymentMethod === "NONE" ? "NOT_REQUIRED" : "UNPAID",
        basePriceCents: quote.basePriceCents,
        priceRuleLabel: quote.priceRuleLabel,
        discountCents: quote.discountCents,
        discountReason: quote.discountReason,
        totalCents: quote.totalCents,
        currency: settings.currency,
        note: note ?? null,
        // Kein Vermerk in adminNote: das Mitglied sieht diese Notiz als Ablehnungsgrund. Der Partnerverein
        // steht in viaTenantId, der Tarif im Audit-Eintrag.
        adminNote: null,
        confirmedAt: status === "CONFIRMED" ? new Date() : null,
      },
    };
  });
  if (!result.ok) return fail(result.error ?? t("bookings.err.slotTaken"));
  const { booking } = result;

  if (status === "CONFIRMED" && booking.paymentMethod === "INVOICE") await ensureInvoiceForBooking(booking.id);
  if (status === "PENDING") void notifyBooking(booking.id, "pending", ctx.user).catch(() => undefined);
  // Bestätigung per E-Mail an das Mitglied (läuft über den Partnerverein, siehe notifyBooking).
  if (status === "CONFIRMED") void notifyBooking(booking.id, "confirmed", ctx.user).catch(() => undefined);
  void audit({ tenantId: owner.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "booking.partner.create", entity: "Booking", entityId: booking.id, detail: `«${resource.name}» über Partnerverein ${ctx.tenant.name}${g.priceFactorPercent !== 100 ? ` · ${partnerRateLabel(g.priceFactorPercent)}` : ""}` });

  revalidatePath("/bookings");
  redirect(`/bookings/${booking.id}`);
}
