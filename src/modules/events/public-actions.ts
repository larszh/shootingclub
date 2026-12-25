"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { clientIp, throttle } from "@/lib/auth";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { getRequestLocale, getT, getTenantLocale, type TFunction } from "@/lib/i18n";
import { requireModule } from "@/lib/tenant";
import { clubGuestSchema, canCancelGuest, guestManagePath, guestSignupSchema, guestUpdateSchema } from "./public";
import { promoteWaitlist } from "./waitlist-service";
import { cancelGuest, findGuest, findPublicEvent, mailGuest, newPublicToken, signUpGuest, updateGuest, type GuestFailure } from "./public-service";

const HOUR = 3_600_000;
const tr = async () => getT(await getRequestLocale());

function invalid(t: TFunction, error: z.ZodError): ActionResult<never> {
  const fe: Record<string, string> = {};
  for (const i of error.issues) fe[String(i.path[0] ?? "form")] ??= t(i.message);
  return fail(Object.values(fe)[0] ?? t("club.guest.err.failed"), fe);
}

function failureText(t: TFunction, f: GuestFailure): string {
  if (f.code === "seats") return t(`club.guest.err.seats.${f.free === 1 ? "one" : "other"}`, { n: f.free ?? 0 });
  return t(`club.guest.err.${f.code}`);
}

const fields = (fd: FormData) => ({
  name: fd.get("name") ?? "", email: fd.get("email") ?? "", phone: fd.get("phone") ?? "", persons: fd.get("persons") ?? 1, note: fd.get("note") ?? "",
});

function revalidateEvent(eventId: string) {
  revalidatePath("/events");
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/admin/events");
}

// ---------------------------------------------------------------------------
// Öffentliche Seite (ohne Anmeldung)
// ---------------------------------------------------------------------------

export async function publicSignUpAction(token: string, _prev: ActionResult<{ existing: boolean }> | null, fd: FormData): Promise<ActionResult<{ existing: boolean }>> {
  const locale = await getRequestLocale();
  const t = getT(locale);
  // Falle für Formular-Roboter: für Menschen unsichtbares Feld. So tun, als hätte es geklappt.
  if (String(fd.get("website") ?? "").trim()) return ok({ existing: false });
  const e = await findPublicEvent(String(token));
  if (!e) return fail(t("club.guest.err.notFound"));
  const parsed = guestSignupSchema.safeParse(fields(fd));
  if (!parsed.success) return invalid(t, parsed.error);
  // Nur gültige Eingaben zählen: Am Schnuppertag melden sich viele über dasselbe WLAN an
  if (throttle(`event-signup-ip:${await clientIp()}`, 60, HOUR)) return fail(t("club.guest.err.tooMany"));
  const res = await signUpGuest(e.id, parsed.data, { locale, source: "PUBLIC", waitlist: fd.get("waitlist") === "on" });
  if (!res.ok) return fail(failureText(t, res));
  if (res.existing) {
    // Nur dem Inhaber der Adresse den Link nochmals schicken, höchstens dreimal pro Stunde
    if (!throttle(`event-signup-again:${res.guestId}`, 3, HOUR)) await mailGuest(res.guestId, res.waiting ? "waiting" : "again");
    return ok({ existing: true });
  }
  await mailGuest(res.guestId, res.waiting ? "waiting" : "confirm");
  revalidateEvent(e.id);
  // Direkt auf die eigene Seite: So geht nichts verloren, auch wenn die Mail nicht ankommt.
  redirect(`${guestManagePath(res.manageToken)}?new=1`);
}

export async function updateGuestAction(manageToken: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const t = await tr();
  if (throttle(`event-guest-ip:${await clientIp()}`, 60, HOUR)) return fail(t("club.guest.err.tooMany"));
  const g = await findGuest(String(manageToken));
  if (!g) return fail(t("club.guest.err.notFound"));
  const parsed = guestUpdateSchema.safeParse(fields(fd));
  if (!parsed.success) return invalid(t, parsed.error);
  const res = await updateGuest(g.id, parsed.data);
  if (!res.ok) return fail(failureText(t, res));
  await promoteWaitlist(g.eventId);
  revalidateEvent(g.eventId);
  revalidatePath(guestManagePath(g.manageToken));
  return ok(undefined, t("club.guest.saved"));
}

export async function cancelGuestAction(manageToken: string): Promise<ActionResult> {
  const t = await tr();
  if (throttle(`event-guest-ip:${await clientIp()}`, 60, HOUR)) return fail(t("club.guest.err.tooMany"));
  const g = await findGuest(String(manageToken));
  if (!g) return fail(t("club.guest.err.notFound"));
  if (!canCancelGuest(g.event, new Date())) return fail(t(`club.guest.err.${g.event.isCancelled ? "cancelled" : "started"}`));
  await cancelGuest({ id: g.id });
  await promoteWaitlist(g.eventId);
  revalidateEvent(g.eventId);
  revalidatePath(guestManagePath(g.manageToken));
  return ok(undefined, t("club.guest.cancelledMsg"));
}

// ---------------------------------------------------------------------------
// Verwaltung im Verein (events.manage)
// ---------------------------------------------------------------------------

async function managed(eventId: string) {
  const ctx = await requireModule("events");
  if (!ctx.can("events.manage")) return null;
  const event = await db.event.findFirst({ where: { id: String(eventId), tenantId: ctx.tenant.id }, select: { id: true, title: true, publicToken: true, rsvpEnabled: true } });
  return event ? { ctx, event } : null;
}

export async function setPublicSignupAction(eventId: string, enabled: boolean): Promise<ActionResult> {
  const t = await tr();
  const m = await managed(eventId);
  if (!m) return fail(t("club.guest.err.denied"));
  await db.event.update({
    where: { id: m.event.id },
    data: { publicSignup: !!enabled, ...(enabled ? { rsvpEnabled: true, publicToken: m.event.publicToken ?? newPublicToken() } : {}) },
  });
  await audit({ tenantId: m.ctx.tenant.id, actorId: m.ctx.user.id, actorName: m.ctx.user.name, action: enabled ? "event.public.on" : "event.public.off", entity: "Event", entityId: m.event.id, detail: m.event.title });
  revalidateEvent(m.event.id);
  return ok(undefined, t(enabled ? "club.guest.admin.onMsg" : "club.guest.admin.offMsg"));
}

export async function addClubGuestAction(eventId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const t = await tr();
  const m = await managed(eventId);
  if (!m) return fail(t("club.guest.err.denied"));
  const parsed = clubGuestSchema.safeParse(fields(fd));
  if (!parsed.success) return invalid(t, parsed.error);
  const res = await signUpGuest(m.event.id, parsed.data, { locale: await getTenantLocale(m.ctx.tenant.id), source: "CLUB", waitlist: fd.get("waitlist") === "on" });
  if (!res.ok) return fail(failureText(t, res));
  if (parsed.data.email) await mailGuest(res.guestId, res.waiting ? "waiting" : "confirm");
  revalidateEvent(m.event.id);
  return ok(undefined, t(res.waiting ? "club.wait.admin.added" : "club.guest.admin.added", { name: parsed.data.name }));
}

export async function removeClubGuestAction(guestId: string): Promise<ActionResult> {
  const t = await tr();
  const ctx = await requireModule("events");
  if (!ctx.can("events.manage")) return fail(t("club.guest.err.denied"));
  const g = await db.eventGuest.findFirst({ where: { id: String(guestId), tenantId: ctx.tenant.id }, select: { id: true, eventId: true, name: true, event: { select: { startsAt: true } } } });
  if (!g || !(await cancelGuest({ id: g.id }))) return fail(t("club.guest.err.notFound"));
  if (g.event.startsAt.getTime() > Date.now()) await mailGuest(g.id, "removed");
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "event.guest.remove", entity: "EventGuest", entityId: g.id });
  await promoteWaitlist(g.eventId);
  revalidateEvent(g.eventId);
  return ok(undefined, t("club.guest.admin.removed", { name: g.name }));
}
