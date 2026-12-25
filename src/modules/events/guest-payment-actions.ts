"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { clientIp, throttle } from "@/lib/auth";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { getRequestLocale, getT } from "@/lib/i18n";
import { formatMoneyLocale } from "@/lib/i18n/core";
import { requireModule } from "@/lib/tenant";
import { refundGuestOnline, returnGuestCash, startGuestPayment, takeGuestCash } from "./guest-payment-service";
import { findGuest } from "./public-service";

/** Öffentlich: offenen Betrag der eigenen Anmeldung online bezahlen (Zugang über den persönlichen Link). */
export async function payGuestAction(manageToken: string): Promise<ActionResult> {
  const t = getT(await getRequestLocale());
  if (throttle(`event-guest-pay:${await clientIp()}`, 40, 3_600_000)) return fail(t("club.guest.err.tooMany"));
  const g = await findGuest(String(manageToken));
  if (!g) return fail(t("club.guest.err.notFound"));
  const res = await startGuestPayment(g);
  if (!res.ok) return fail(t(`club.gpay.err.${res.code}`));
  redirect(res.redirectUrl);
}

async function managedGuest(guestId: string) {
  const ctx = await requireModule("events");
  if (!ctx.can("events.manage")) return null;
  const guest = await db.eventGuest.findFirst({ where: { id: String(guestId), tenantId: ctx.tenant.id }, select: { id: true, eventId: true, currency: true } });
  return guest ? { ctx, guest } : null;
}

async function run(guestId: string, message: string, fn: (id: string, tenantId: string, actor: { id: string; name: string }) => Promise<number>): Promise<ActionResult> {
  const locale = await getRequestLocale();
  const t = getT(locale);
  const m = await managedGuest(guestId);
  if (!m) return fail(t("club.guest.err.denied"));
  const cents = await fn(m.guest.id, m.ctx.tenant.id, m.ctx.user);
  revalidatePath(`/events/${m.guest.eventId}`);
  return cents > 0 ? ok(undefined, t(message, { amount: formatMoneyLocale(cents, locale, m.guest.currency) })) : fail(t("club.gpay.admin.nothing"));
}

export const takeGuestCashAction = async (guestId: string) => run(guestId, "club.gpay.admin.cashDone", takeGuestCash);
export const returnGuestCashAction = async (guestId: string) => run(guestId, "club.gpay.admin.returnedDone", returnGuestCash);

/** Zu viel Bezahltes über den Anbieter zurück. Wie alle Rückerstattungen nur für Administratoren. */
export async function refundGuestAction(guestId: string): Promise<ActionResult> {
  const locale = await getRequestLocale();
  const t = getT(locale);
  const m = await managedGuest(guestId);
  if (!m || !m.ctx.can("tenant.manage")) return fail(t("club.gpay.admin.adminOnly"));
  const { cents, failure } = await refundGuestOnline(m.guest.id, m.ctx.tenant.id, m.ctx.user);
  revalidatePath(`/events/${m.guest.eventId}`);
  revalidatePath("/admin/bookings/payments");
  if (failure) return fail(t(`club.refund.err.${failure.code}`, { detail: failure.detail ?? "", max: "" }));
  return ok(undefined, t("club.refund.done", { amount: formatMoneyLocale(cents, locale, m.guest.currency) }));
}
