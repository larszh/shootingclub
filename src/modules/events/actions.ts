"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { accessStatusWhere } from "@/lib/membership-access";
import { requireModule } from "@/lib/tenant";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { addDays, todayZurich, zurichToUtc } from "@/lib/time";
import { announcementSchema, computeTimes, daysBetween, eventFormSchema, recurrenceDates, rsvpSchema, type EventTimes, type RsvpStatus } from "./types";
import { getBaseUrl, tenantFeedPath, userFeedPath } from "./queries";
import { notify } from "@/lib/notify";
import { formatDate, formatDateTime } from "@/lib/i18n/core";
import { getRequestLocale, getT } from "@/lib/i18n";
import { localizeMessage } from "@/modules/billing/ui/i18n";
import { purgeContentTranslations } from "@/modules/ai/content/service";
import { freeSeats, relevantChange } from "./public";
import { promoteWaitlist } from "./waitlist-service";
import { countSeats, lockEvent, mailEventGuests, newPublicToken } from "./public-service";
import { eventsHaveGuestMoney } from "./guest-payment-service";
import { longDateL, whenLabelL } from "./ui/i18n";

function revalidateEvents(eventId?: string) {
  revalidatePath("/events");
  revalidatePath("/admin/events");
  revalidatePath("/");
  if (eventId) revalidatePath(`/events/${eventId}`);
}

function zodFieldErrors(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const key = String(i.path[0] ?? "form");
    if (!out[key]) out[key] = i.message;
  }
  return out;
}

async function requireManager() {
  const ctx = await requireModule("events");
  if (!ctx.can("events.manage")) return null;
  return ctx;
}

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : undefined;
};

// ---------------------------------------------------------------------------
// Anlässe verwalten
// ---------------------------------------------------------------------------

export async function saveEventAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const ctx = await requireManager();
  if (!ctx) return fail("Du darfst keine Anlässe verwalten.");

  const parsed = eventFormSchema.safeParse({
    id: str(formData, "id"),
    title: str(formData, "title") ?? "",
    kind: str(formData, "kind"),
    date: str(formData, "date") ?? "",
    allDay: formData.get("allDay") === "on",
    timeFrom: str(formData, "timeFrom"),
    timeTo: str(formData, "timeTo"),
    endDate: str(formData, "endDate"),
    location: str(formData, "location"),
    description: str(formData, "description"),
    rsvpEnabled: formData.get("rsvpEnabled") === "on",
    publicSignup: formData.get("publicSignup") === "on",
    capacity: str(formData, "capacity"),
    guestPrice: str(formData, "guestPrice"),
    deadlineDate: str(formData, "deadlineDate"),
    deadlineTime: str(formData, "deadlineTime"),
    repeat: str(formData, "repeat") || "NONE",
    repeatMode: str(formData, "repeatMode") || "COUNT",
    repeatCount: str(formData, "repeatCount"),
    repeatUntil: str(formData, "repeatUntil"),
  });
  if (!parsed.success) {
    const fe = zodFieldErrors(parsed.error.issues);
    return fail(Object.values(fe)[0] ?? "Bitte Eingaben prüfen.", fe);
  }
  const input = parsed.data;
  const deadlineOffset = input.rsvpEnabled && input.deadlineDate ? daysBetween(input.date, input.deadlineDate) : null;

  const base = {
    title: input.title,
    kind: input.kind,
    allDay: input.allDay,
    location: input.location ?? null,
    description: input.description ?? null,
    rsvpEnabled: input.rsvpEnabled,
    capacity: input.rsvpEnabled ? (input.capacity ?? null) : null,
    publicSignup: input.rsvpEnabled && input.publicSignup,
    guestPriceCents: input.rsvpEnabled ? input.guestPrice : null,
  };
  // Jeder Termin bekommt einen eigenen Link, auch bei Serien
  const token = () => (base.publicSignup ? { publicToken: newPublicToken() } : {});

  if (input.id) {
    const existing = await db.event.findFirst({ where: { id: input.id, tenantId: ctx.tenant.id }, select: { id: true, startsAt: true, endsAt: true, allDay: true, location: true, isCancelled: true, publicToken: true } });
    if (!existing) return fail("Anlass nicht gefunden.");
    const times = computeTimes(input, input.date, deadlineOffset);
    if ("error" in times) return fail(times.error, { [times.field]: times.error });
    await db.event.update({ where: { id: existing.id }, data: { ...base, ...times, ...(existing.publicToken ? {} : token()) } });
    // Mehr Plätze: Wartende rücken sofort nach (blockiert das Speichern nie)
    await promoteWaitlist(existing.id).catch((e) => console.error("[anlässe] Warteliste:", (e as Error).message));
    revalidateEvents(existing.id);
    // Neue Zeit oder neuer Ort: Angemeldete informieren (nie blockierend, nicht bei abgesagten oder vergangenen Anlässen)
    if (!existing.isCancelled && times.startsAt.getTime() > Date.now() && relevantChange(existing, { ...times, allDay: base.allDay, location: base.location })) {
      void notifyEventChange(ctx.tenant.id, existing.id, ctx.user.id).catch(() => undefined);
    }
    redirect(`/events/${existing.id}?saved=1`);
  }

  const dates = recurrenceDates(input);
  if (!Array.isArray(dates)) return fail(dates.error, { [dates.field]: dates.error });
  const all: EventTimes[] = [];
  for (const d of dates) {
    const t = computeTimes(input, d, deadlineOffset);
    if ("error" in t) return fail(t.error, { [t.field]: t.error });
    all.push(t);
  }

  if (all.length === 1) {
    const created = await db.event.create({ data: { ...base, ...all[0]!, ...token(), tenantId: ctx.tenant.id, createdById: ctx.user.id } });
    revalidateEvents(created.id);
    redirect(`/events/${created.id}?created=1`);
  }
  await db.event.createMany({ data: all.map((t) => ({ ...base, ...t, ...token(), tenantId: ctx.tenant.id, createdById: ctx.user.id })) });
  revalidateEvents();
  redirect(`/admin/events?series=${all.length}`);
}

export async function setEventCancelledAction(eventId: string, cancelled: boolean): Promise<ActionResult> {
  const ctx = await requireManager();
  if (!ctx) return fail("Keine Berechtigung.");
  const res = await db.event.updateMany({ where: { id: String(eventId), tenantId: ctx.tenant.id }, data: { isCancelled: !!cancelled } });
  if (res.count === 0) return fail("Anlass nicht gefunden.");
  revalidateEvents(eventId);
  // Angemeldete (Ja/Vielleicht/Warteliste) informieren – nie blockierend
  void notifyEventCancellation(ctx.tenant.id, String(eventId), !!cancelled, ctx.user.id)
    .then(() => (cancelled ? undefined : promoteWaitlist(String(eventId))))
    .catch(() => undefined);
  return ok(undefined, cancelled ? "Anlass abgesagt." : "Anlass findet wieder statt.");
}

async function notifyEventCancellation(tenantId: string, eventId: string, cancelled: boolean, actorId: string) {
  const ev = await db.event.findFirst({
    where: { id: eventId, tenantId },
    select: { id: true, title: true, startsAt: true, allDay: true, rsvps: { where: { status: { in: ["YES", "MAYBE", "WAIT"] } }, select: { userId: true } } },
  });
  if (!ev || ev.startsAt.getTime() < Date.now() - 86_400_000) return;
  await mailEventGuests(ev.id, cancelled ? "cancelled" : "restored");
  const userIds = ev.rsvps.map((r) => r.userId).filter((id) => id !== actorId);
  if (!userIds.length) return;
  const date = ev.allDay ? formatDate(ev.startsAt, "de") : formatDateTime(ev.startsAt, "de");
  const key = cancelled ? "cancelled" : "restored";
  await notify({
    tenantId,
    userIds,
    topic: "events",
    title: cancelled ? `Abgesagt: ${ev.title}` : `Findet doch statt: ${ev.title}`,
    body: cancelled ? `Der Anlass vom ${date} findet nicht statt.` : `Der Anlass vom ${date} findet wie geplant statt.`,
    url: `/events/${ev.id}`,
    tag: `event:${ev.id}`,
    i18n: {
      title: `notify.event.${key}.title`,
      body: `notify.event.${key}.body`,
      vars: { title: ev.title, date },
      localeVars: (locale) => ({ date: ev.allDay ? formatDate(ev.startsAt, locale) : formatDateTime(ev.startsAt, locale) }),
    },
  });
}

/** Angemeldete (Ja/Vielleicht) und Personen ohne Konto über neue Zeit oder neuen Ort informieren. */
async function notifyEventChange(tenantId: string, eventId: string, actorId: string) {
  const ev = await db.event.findFirst({
    where: { id: eventId, tenantId },
    select: { id: true, title: true, startsAt: true, endsAt: true, allDay: true, location: true, rsvps: { where: { status: { in: ["YES", "MAYBE", "WAIT"] } }, select: { userId: true } } },
  });
  if (!ev) return;
  await mailEventGuests(ev.id, "changed");
  const userIds = ev.rsvps.map((r) => r.userId).filter((id) => id !== actorId);
  if (!userIds.length) return;
  const vars = (locale: Parameters<typeof getT>[0]) => ({ title: ev.title, when: `${longDateL(ev.startsAt, locale)}, ${whenLabelL(ev, locale)}`, place: ev.location ? `, ${ev.location}` : "" });
  const t = getT("de");
  await notify({
    tenantId,
    userIds,
    topic: "events",
    title: t("club.event.changed.title", vars("de")),
    body: t("club.event.changed.body", vars("de")),
    url: `/events/${ev.id}`,
    tag: `event:${ev.id}`,
    i18n: { title: "club.event.changed.title", body: "club.event.changed.body", localeVars: vars },
  });
}

export async function deleteEventAction(eventId: string): Promise<ActionResult> {
  const ctx = await requireManager();
  if (!ctx) return fail("Keine Berechtigung.");
  const event = await db.event.findFirst({ where: { id: String(eventId), tenantId: ctx.tenant.id }, select: { id: true, startsAt: true, isCancelled: true } });
  if (!event) return fail("Anlass nicht gefunden.");
  if (await eventsHaveGuestMoney([event.id])) return fail(getT(await getRequestLocale())("club.gpay.err.delete"));
  // Personen ohne Konto sehen sonst nirgends, dass der Anlass nicht mehr stattfindet (vor dem Löschen, danach fehlt die Adresse)
  if (!event.isCancelled && event.startsAt.getTime() > Date.now()) await mailEventGuests(event.id, "cancelled");
  await db.event.deleteMany({ where: { id: event.id, tenantId: ctx.tenant.id } });
  await purgeContentTranslations(ctx.tenant.id, "event", [String(eventId)]);
  revalidateEvents(eventId);
  return ok(undefined, "Anlass gelöscht.");
}

// ---------------------------------------------------------------------------
// An- und Abmeldung
// ---------------------------------------------------------------------------

export async function rsvpAction(input: { eventId: string; status: string; guests?: number; note?: string }): Promise<ActionResult> {
  const ctx = await requireModule("events");
  // Meldungen in der Sprache des Mitglieds
  const locale = await getRequestLocale();
  const tr = getT(locale);
  const parsed = rsvpSchema.safeParse(input);
  if (!parsed.success) return fail(localizeMessage(parsed.error.issues[0]?.message ?? "Ungültige Eingabe.", locale));
  const { eventId, status, note } = parsed.data;
  const guests = status === "NO" ? 0 : parsed.data.guests;

  const event = await db.event.findFirst({ where: { id: eventId, tenantId: ctx.tenant.id } });
  if (!event) return fail(tr("money.events.msg.notFound"));
  const now = new Date();
  if (!event.rsvpEnabled) return fail(tr("money.events.reason.noRsvp"));
  if (event.isCancelled) return fail(tr("money.events.reason.cancelled"));
  if (event.startsAt.getTime() <= now.getTime()) return fail(tr("money.events.reason.started"));
  // Nach der Frist kann man sich noch abmelden (der Platz geht an die Warteliste), aber nicht mehr anmelden
  const late = !!event.rsvpDeadline && event.rsvpDeadline.getTime() < now.getTime();
  if (late && status !== "NO") return fail(tr("money.events.reason.deadline"));

  const result = await db.$transaction(async (tx): Promise<{ error: ActionResult } | { saved: RsvpStatus; freed: boolean }> => {
    // Zeile sperren, damit parallele Zusagen die Kapazität nicht gemeinsam überschreiten
    await lockEvent(tx, event.id);
    const where = { eventId_userId: { eventId: event.id, userId: ctx.user.id } };
    const prev = await tx.eventRsvp.findUnique({ where, select: { status: true, guests: true, waitlistedAt: true } });
    if (late && prev?.status !== "YES" && prev?.status !== "WAIT") return { error: fail(tr("money.events.reason.deadline")) };
    let saved: RsvpStatus = status;
    if (status === "YES" || status === "WAIT") {
      const { capacity } = await tx.event.findUniqueOrThrow({ where: { id: event.id }, select: { capacity: true } });
      const free = freeSeats(capacity, await countSeats(tx, event.id, { exceptUserId: ctx.user.id }));
      // Wer schon dabei ist und nicht mehr Personen mitbringt, darf immer speichern (auch wenn der Verein die Plätze gekürzt hat)
      const fits = free === null || 1 + guests <= free || (prev?.status === "YES" && guests <= prev.guests);
      if (status === "YES" && !fits) {
        return { error: free && free > 0 ? fail(tr(`money.events.msg.seatsLeft.${free === 1 ? "one" : "other"}`, { n: free })) : fail(tr("money.events.msg.full")) };
      }
      // Inzwischen hat es doch Platz: direkt zusagen
      if (fits) saved = "YES";
    }
    // Wer schon wartet, behält beim Ändern seinen Rang
    const waitlistedAt = saved === "WAIT" ? (prev?.status === "WAIT" ? (prev.waitlistedAt ?? now) : now) : null;
    const data = { status: saved, guests, note: note ?? null, waitlistedAt };
    await tx.eventRsvp.upsert({ where, update: data, create: { eventId: event.id, userId: ctx.user.id, ...data } });
    return { saved, freed: prev?.status === "YES" && (saved !== "YES" || guests < prev.guests) };
  });
  if ("error" in result) return result.error;
  if (result.freed) await promoteWaitlist(event.id);
  revalidateEvents(event.id);
  return ok(undefined, tr(result.saved === "WAIT" ? "club.wait.msg.joined" : `money.events.msg.${result.saved === "YES" ? "yes" : result.saved === "MAYBE" ? "maybe" : "no"}`));
}

// ---------------------------------------------------------------------------
// Mitteilungen
// ---------------------------------------------------------------------------

async function requireAnnouncer() {
  const ctx = await requireModule("events");
  if (!ctx.can("announcements.manage")) return null;
  return ctx;
}

export async function saveAnnouncementAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const ctx = await requireAnnouncer();
  if (!ctx) return fail("Du darfst keine Mitteilungen verwalten.");
  const parsed = announcementSchema.safeParse({
    id: str(formData, "id"),
    title: str(formData, "title") ?? "",
    body: str(formData, "body") ?? "",
    pinned: formData.get("pinned") === "on",
    expiresOn: str(formData, "expiresOn"),
  });
  if (!parsed.success) {
    const fe = zodFieldErrors(parsed.error.issues);
    return fail(Object.values(fe)[0] ?? "Bitte Eingaben prüfen.", fe);
  }
  const { id, title, body, pinned, expiresOn } = parsed.data;
  // Neue Mitteilungen dürfen nicht schon abgelaufen sein (beim Bearbeiten ist ein Datum in der Vergangenheit erlaubt, um sie auszublenden)
  if (!id && expiresOn && expiresOn < todayZurich()) {
    return fail("«Sichtbar bis» darf nicht in der Vergangenheit liegen.", { expiresOn: "«Sichtbar bis» darf nicht in der Vergangenheit liegen." });
  }
  // Ablauf am Ende des gewählten Tages (Schweizer Zeit)
  const expiresAt = expiresOn ? zurichToUtc(addDays(expiresOn, 1), "00:00") : null;
  if (id) {
    const res = await db.announcement.updateMany({ where: { id, tenantId: ctx.tenant.id }, data: { title, body, pinned, expiresAt } });
    if (res.count === 0) return fail("Mitteilung nicht gefunden.");
  } else {
    const created = await db.announcement.create({ data: { tenantId: ctx.tenant.id, authorId: ctx.user.id, title, body, pinned, expiresAt }, select: { id: true } });
    // Neue Mitteilung an alle Mitglieder (ausser Verfasser) – nie blockierend
    void notifyAnnouncement(ctx.tenant.id, ctx.user.id, created.id, title, body).catch(() => undefined);
  }
  revalidateEvents();
  redirect("/admin/events/announcements?saved=1");
}

async function notifyAnnouncement(tenantId: string, authorId: string, announcementId: string, title: string, body: string) {
  const members = await db.membership.findMany({ where: { tenantId, status: accessStatusWhere(), NOT: { userId: authorId } }, select: { userId: true } });
  if (!members.length) return;
  await notify({
    tenantId,
    userIds: members.map((m) => m.userId),
    topic: "announcements",
    title: `Mitteilung: ${title}`,
    body: body.slice(0, 2000),
    url: "/events",
    tag: `announcement:${announcementId}`,
    i18n: { title: "notify.announcement.title", vars: { title } },
    dedupeKey: `announcement:${announcementId}`,
  });
}

export async function toggleAnnouncementPinAction(id: string): Promise<ActionResult> {
  const ctx = await requireAnnouncer();
  if (!ctx) return fail("Keine Berechtigung.");
  const a = await db.announcement.findFirst({ where: { id: String(id), tenantId: ctx.tenant.id }, select: { id: true, pinned: true } });
  if (!a) return fail("Mitteilung nicht gefunden.");
  await db.announcement.update({ where: { id: a.id }, data: { pinned: !a.pinned } });
  revalidateEvents();
  return ok(undefined, a.pinned ? "Nicht mehr angeheftet." : "Angeheftet.");
}

export async function deleteAnnouncementAction(id: string): Promise<ActionResult> {
  const ctx = await requireAnnouncer();
  if (!ctx) return fail("Keine Berechtigung.");
  const res = await db.announcement.deleteMany({ where: { id: String(id), tenantId: ctx.tenant.id } });
  if (res.count === 0) return fail("Mitteilung nicht gefunden.");
  await purgeContentTranslations(ctx.tenant.id, "announcement", [String(id)]);
  revalidateEvents();
  return ok(undefined, "Mitteilung gelöscht.");
}

// ---------------------------------------------------------------------------
// Kalender-Abos
// ---------------------------------------------------------------------------

function newToken() {
  return randomBytes(32).toString("base64url");
}

export type FeedLink = { url: string };

/** Erstellt den Vereins-Feed bei Bedarf (jedes Mitglied darf ihn abrufen). */
export async function ensureTenantFeedAction(): Promise<ActionResult<FeedLink>> {
  const ctx = await requireModule("events");
  const t = await db.tenant.findUnique({ where: { id: ctx.tenant.id }, select: { calendarToken: true } });
  let token = t?.calendarToken ?? null;
  if (!token) {
    token = newToken();
    // Nur setzen, wenn noch keiner existiert (parallel erzeugte Tokens nicht überschreiben)
    await db.tenant.updateMany({ where: { id: ctx.tenant.id, calendarToken: null }, data: { calendarToken: token } });
    const again = await db.tenant.findUnique({ where: { id: ctx.tenant.id }, select: { calendarToken: true } });
    token = again?.calendarToken ?? token;
  }
  revalidatePath("/events");
  return ok({ url: (await getBaseUrl()) + tenantFeedPath(token) });
}

export async function regenerateTenantFeedAction(): Promise<ActionResult<FeedLink>> {
  const ctx = await requireModule("events");
  if (!ctx.can("tenant.manage")) return fail("Nur Admins können den Vereins-Link erneuern.");
  const token = newToken();
  await db.tenant.update({ where: { id: ctx.tenant.id }, data: { calendarToken: token } });
  revalidatePath("/events");
  revalidatePath("/admin/events");
  return ok({ url: (await getBaseUrl()) + tenantFeedPath(token) }, "Neuer Link erstellt. Der alte Link funktioniert nicht mehr.");
}

export async function ensureMyFeedAction(): Promise<ActionResult<FeedLink>> {
  const ctx = await requireModule("events");
  const u = await db.user.findUnique({ where: { id: ctx.user.id }, select: { calendarToken: true } });
  let token = u?.calendarToken ?? null;
  if (!token) {
    token = newToken();
    await db.user.updateMany({ where: { id: ctx.user.id, calendarToken: null }, data: { calendarToken: token } });
    const again = await db.user.findUnique({ where: { id: ctx.user.id }, select: { calendarToken: true } });
    token = again?.calendarToken ?? token;
  }
  revalidatePath("/events");
  return ok({ url: (await getBaseUrl()) + userFeedPath(token) });
}

export async function regenerateMyFeedAction(): Promise<ActionResult<FeedLink>> {
  const ctx = await requireModule("events");
  const token = newToken();
  await db.user.update({ where: { id: ctx.user.id }, data: { calendarToken: token } });
  revalidatePath("/events");
  return ok({ url: (await getBaseUrl()) + userFeedPath(token) }, getT(await getRequestLocale())("money.cal.newLink"));
}
