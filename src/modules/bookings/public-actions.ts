"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { clientIp, throttle } from "@/lib/auth";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { getRequestLocale, getT } from "@/lib/i18n";
import { formatMoneyLocale } from "@/lib/i18n/core";
import { requirePermission } from "@/lib/tenant";
import { guestSlots } from "@/modules/sharing/service";
import { guestBookingPath, guestContactSchema, guestPayChoices } from "./guest";
import { cancelGuestBooking, createPublicBooking, findGuestBooking, findPublicBooking, guestProviderKey, newPublicBookingToken, publicSlotSource, startGuestBookingPayment } from "./public-service";
import { getBookingSettings, listResources } from "./queries";
import type { SlotsResult } from "./slot-actions";
import { expectedTotalSchema, isCalendarDate, PERSONS_LIMIT } from "./types";

const HOUR = 3_600_000;

// ---------------------------------------------------------------------------
// Öffentliche Seite (ohne Anmeldung)
// ---------------------------------------------------------------------------

/** Freie Zeiten einer Anlage, die ohne Konto buchbar ist. */
export async function fetchPublicSlotsAction(token: string, resourceId: string, dateStr: string, durationMinutes: number, persons = 1): Promise<SlotsResult> {
  const t = getT(await getRequestLocale());
  if (throttle(`booking-guest-slots:${await clientIp()}`, 600, HOUR)) return { slots: [], error: t("club.guest.err.tooMany") };
  const p = await findPublicBooking(String(token));
  const source = p && publicSlotSource(p, String(resourceId));
  if (!source) return { slots: [], error: t("club.gbook.err.gone") };
  return guestSlots(source, dateStr, durationMinutes, persons, t, { kind: "GUEST" });
}

const slotSchema = z.object({
  resourceId: z.string().min(1).max(40),
  date: z.string().refine(isCalendarDate),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  durationMinutes: z.coerce.number().int().min(5).max(24 * 60),
  persons: z.coerce.number().int().min(1).max(PERSONS_LIMIT).default(1),
  note: z.string().trim().max(191).optional(),
  paymentMethod: z.string().max(20).optional(),
  expectedTotalCents: expectedTotalSchema,
});

export async function createPublicBookingAction(token: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const locale = await getRequestLocale();
  const t = getT(locale);
  // Falle für Formular-Roboter: für Menschen unsichtbares Feld.
  if (String(fd.get("website") ?? "").trim()) return fail(t("club.guest.err.failed"));
  const p = await findPublicBooking(String(token));
  if (!p) return fail(t("club.gbook.err.gone"));
  const contact = guestContactSchema.safeParse({ name: fd.get("name") ?? "", email: fd.get("email") ?? "", phone: fd.get("phone") ?? "" });
  if (!contact.success) {
    const fe: Record<string, string> = {};
    for (const i of contact.error.issues) fe[String(i.path[0] ?? "form")] ??= t(i.message);
    return fail(Object.values(fe)[0] ?? t("club.guest.err.failed"), fe);
  }
  const optional = (k: string) => fd.get(k) || undefined;
  const slot = slotSchema.safeParse({
    resourceId: fd.get("resourceId"), date: fd.get("date"), time: fd.get("time"), durationMinutes: fd.get("durationMinutes"),
    persons: optional("persons"), note: optional("note"), paymentMethod: optional("paymentMethod"), expectedTotalCents: optional("expectedTotalCents"),
  });
  if (!slot.success) return fail(t("bookings.err.incomplete"));
  if (throttle(`booking-guest-ip:${await clientIp()}`, 20, HOUR)) return fail(t("club.guest.err.tooMany"));
  const res = await createPublicBooking(p, { ...slot.data, ...contact.data }, locale, t);
  if (!res.ok) return fail(res.error);
  revalidatePath("/bookings");
  revalidatePath("/admin/bookings", "layout");
  redirect(`${guestBookingPath(res.manageToken)}?new=1`);
}

export async function cancelGuestBookingAction(manageToken: string): Promise<ActionResult> {
  const locale = await getRequestLocale();
  const t = getT(locale);
  if (throttle(`booking-guest-ip:${await clientIp()}`, 60, HOUR)) return fail(t("club.guest.err.tooMany"));
  const b = await findGuestBooking(String(manageToken));
  if (!b) return fail(t("club.guest.err.notFound"));
  const res = await cancelGuestBooking(b);
  if (!res.ok) return fail(res.code === "deadline" ? t("bookings.err.cancelDeadline", { hours: res.hours }) : t("bookings.err.ended"));
  revalidatePath("/bookings");
  revalidatePath("/admin/bookings", "layout");
  revalidatePath(guestBookingPath(b.guestToken!));
  if (res.refund === "done") return ok(undefined, t("club.cancel.done", { amount: formatMoneyLocale(res.amountCents, locale, b.currency) }));
  return ok(undefined, t(res.refund === "open" ? "club.cancel.open" : "bookings.msg.cancelled"));
}

export async function payGuestBookingAction(manageToken: string): Promise<ActionResult> {
  const locale = await getRequestLocale();
  const t = getT(locale);
  if (throttle(`booking-guest-pay:${await clientIp()}`, 40, HOUR)) return fail(t("club.guest.err.tooMany"));
  const b = await findGuestBooking(String(manageToken));
  if (!b) return fail(t("club.guest.err.notFound"));
  const res = await startGuestBookingPayment(b.guestToken!, locale);
  if (res.ok) redirect(res.redirectUrl);
  revalidatePath(guestBookingPath(b.guestToken!));
  return fail(res.code === "provider" ? res.error : t(res.code === "alreadyPaid" ? "club.gpay.err.alreadyPaid" : `club.gbook.err.${res.code}`));
}

// ---------------------------------------------------------------------------
// Verwaltung
// ---------------------------------------------------------------------------

export async function saveGuestBookingAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requirePermission("tenant.manage");
  const t = getT(await getRequestLocale());
  if (!ctx.hasModule("bookings")) return fail(t("club.guest.err.denied"));
  const tenantId = ctx.tenant.id;
  const [settings, resources] = await Promise.all([getBookingSettings(tenantId), listResources(tenantId, { includeInactive: true })]);
  const wanted = new Set(fd.getAll("resource").map(String));
  const chosen = resources.filter((r) => wanted.has(r.id));
  const guestEnabled = fd.get("guestEnabled") === "on";
  const data = {
    guestEnabled,
    guestApproval: fd.get("guestApproval") === "on",
    guestOnline: fd.get("guestOnline") === "on",
    guestOnsite: fd.get("guestOnsite") === "on",
    guestInfo: String(fd.get("guestInfo") ?? "").trim().slice(0, 1000) || null,
    guestToken: settings.guestToken ?? (guestEnabled ? newPublicBookingToken() : null),
  };
  if (guestEnabled) {
    if (!chosen.some((r) => r.isActive)) return fail(t("club.gbook.admin.err.noResource"));
    const costs = chosen.some((r) => (r.durationOptions ?? settings.durationOptions).some((o) => o.priceCents > 0 || o.personPrices?.some(Boolean) || o.flatPriceCents));
    if (costs && !guestPayChoices(data, !!(await guestProviderKey(tenantId, settings.onlineProvider))).length) return fail(t("club.gbook.admin.err.noPayment"));
  }
  await db.$transaction([
    db.bookingSettings.upsert({
      where: { tenantId },
      create: { tenantId, durationOptionsJson: JSON.stringify(settings.durationOptions), openingHoursJson: JSON.stringify(settings.openingHours), ...data },
      update: data,
    }),
    db.resource.updateMany({ where: { tenantId }, data: { guestBookable: false } }),
    db.resource.updateMany({ where: { tenantId, id: { in: chosen.map((r) => r.id) } }, data: { guestBookable: true } }),
  ]);
  if (guestEnabled !== settings.guestEnabled) {
    await audit({ tenantId, actorId: ctx.user.id, actorName: ctx.user.name, action: guestEnabled ? "booking.guest.on" : "booking.guest.off", entity: "BookingSettings", detail: chosen.map((r) => r.name).join(", ").slice(0, 180) });
  }
  revalidatePath("/admin/bookings", "layout");
  return ok(undefined, t("club.gbook.admin.saved"));
}
