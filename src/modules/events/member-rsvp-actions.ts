"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { getRequestLocale, getT, type Locale } from "@/lib/i18n";
import { accessStatusWhere } from "@/lib/membership-access";
import { notify } from "@/lib/notify";
import { requireModule } from "@/lib/tenant";
import { saveRsvp } from "./rsvp-service";
import { MAX_GUESTS, isRsvpStatus, type RsvpStatus } from "./types";
import { longDateL, whenLabelL } from "./ui/i18n";
import { promoteWaitlist } from "./waitlist-service";

/** An- und Abmelden im Namen eines Mitglieds, z.B. nach einem Anruf (events.manage). */

export type RsvpCandidate = { userId: string; name: string; /** Nur bei gleichen Namen: Nummer oder Jahrgang */ hint: string | null; status: RsvpStatus | null; guests: number };

async function managed(eventId: string) {
  const ctx = await requireModule("events");
  if (!ctx.can("events.manage")) return null;
  const event = await db.event.findFirst({ where: { id: String(eventId), tenantId: ctx.tenant.id }, select: { id: true, title: true, startsAt: true, endsAt: true, allDay: true, isCancelled: true, rsvpEnabled: true } });
  return event ? { ctx, event } : null;
}

/** Alle Mitglieder mit ihrer bisherigen Antwort (erst beim Öffnen des Dialogs geladen). */
export async function rsvpCandidatesAction(eventId: string): Promise<ActionResult<RsvpCandidate[]>> {
  const m = await managed(eventId);
  const t = getT(await getRequestLocale());
  if (!m) return fail(t("club.guest.err.denied"));
  const [members, rsvps] = await Promise.all([
    db.membership.findMany({ where: { tenantId: m.ctx.tenant.id, status: accessStatusWhere(), user: { deletedAt: null } }, select: { userId: true, memberNumber: true, user: { select: { name: true, birthDate: true } } }, orderBy: { user: { name: "asc" } } }),
    db.eventRsvp.findMany({ where: { eventId: m.event.id }, select: { userId: true, status: true, guests: true } }),
  ]);
  const byUser = new Map(rsvps.map((r) => [r.userId, r]));
  const names = new Map<string, number>();
  for (const x of members) names.set(x.user.name, (names.get(x.user.name) ?? 0) + 1);
  return ok(members.map((x) => {
    const r = byUser.get(x.userId);
    return { userId: x.userId, name: x.user.name, hint: names.get(x.user.name)! > 1 ? ([x.memberNumber && `Nr. ${x.memberNumber}`, x.user.birthDate?.getUTCFullYear()].filter(Boolean).join(" · ") || null) : null, status: isRsvpStatus(r?.status) ? r.status : null, guests: r?.guests ?? 0 };
  }));
}

const inputSchema = z.object({
  eventId: z.string().min(1).max(64),
  userId: z.string().min(1).max(64),
  /** null = Antwort löschen */
  status: z.enum(["YES", "MAYBE", "NO"]).nullable(),
  guests: z.number().int().min(0).max(MAX_GUESTS),
});

export async function setMemberRsvpAction(raw: z.input<typeof inputSchema>): Promise<ActionResult<{ status: RsvpStatus | null; guests: number }>> {
  const t = getT(await getRequestLocale());
  const parsed = inputSchema.safeParse(raw);
  const m = parsed.success ? await managed(parsed.data.eventId) : null;
  if (!parsed.success || !m) return fail(t("club.guest.err.denied"));
  const { ctx, event } = m;
  const { userId, status, guests } = parsed.data;
  if (!event.rsvpEnabled) return fail(t("money.events.reason.noRsvp"));
  if (event.isCancelled) return fail(t("money.events.reason.cancelled"));
  const member = await db.membership.findFirst({
    where: { tenantId: ctx.tenant.id, userId, status: accessStatusWhere(), user: { deletedAt: null } },
    select: { user: { select: { name: true, passwordSetAt: true } } },
  });
  if (!member) return fail(t("club.forrsvp.err.member"));
  const { name } = member.user;

  let saved: RsvpStatus | null = null;
  let freed = false;
  if (status === null) {
    const prev = await db.eventRsvp.findUnique({ where: { eventId_userId: { eventId: event.id, userId } }, select: { status: true } });
    await db.eventRsvp.deleteMany({ where: { eventId: event.id, userId } });
    freed = prev?.status === "YES";
  } else {
    // Frist und Beginn gelten für den Verein nicht: Er trägt nach, was telefonisch oder vor Ort kam.
    const r = await saveRsvp({ eventId: event.id, userId, status, guests, waitlist: true });
    if (!r.ok) return fail(t("money.events.msg.full"));
    saved = r.saved;
    freed = r.freed;
    // Wer ein Konto hat, soll es erfahren (und kann es selbst noch ändern)
    if (r.saved !== r.previous && userId !== ctx.user.id && member.user.passwordSetAt && event.startsAt.getTime() > Date.now()) {
      const key = `club.forrsvp.notify.${r.saved}`;
      const vars = (l: Locale) => ({ title: event.title, when: `${longDateL(event.startsAt, l)}, ${whenLabelL(event, l)}` });
      await notify({
        tenantId: ctx.tenant.id, userIds: [userId], topic: "events", title: getT("de")(key, vars("de")), body: vars("de").when,
        url: `/events/${event.id}`, tag: `event:${event.id}`, i18n: { title: key, body: "club.forrsvp.notify.body", localeVars: vars },
      });
    }
  }
  if (freed) await promoteWaitlist(event.id);
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "event.rsvp.byClub", entity: "Event", entityId: event.id, detail: `${name}: ${saved ?? "Antwort gelöscht"}` });
  revalidatePath(`/events/${event.id}`);
  revalidatePath("/events");
  revalidatePath("/admin/events");
  return ok({ status: saved, guests: saved === "NO" || saved === null ? 0 : guests }, t(saved ? `club.forrsvp.done.${saved}` : "club.forrsvp.done.none", { name }));
}
