import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { notify } from "@/lib/notify";
import { getT } from "@/lib/i18n";
import { freeSeats } from "./public";
import { countSeats, lockEvent, mailGuest } from "./public-service";
import { isEventsModuleEnabled } from "./queries";
import { longDateL, whenLabelL } from "./ui/i18n";
import { canPromote, guestKey, memberKey, pickFromWaitlist, type WaitlistEntry } from "./waitlist";

type Client = Prisma.TransactionClient | typeof db;
type Entry = WaitlistEntry & ({ kind: "member"; userId: string } | { kind: "guest"; guestId: string });

/** Alle Wartenden eines Anlasses (unsortiert). */
export async function loadWaitlist(client: Client, eventId: string): Promise<Entry[]> {
  const [members, guests] = await Promise.all([
    client.eventRsvp.findMany({ where: { eventId, status: "WAIT" }, select: { userId: true, guests: true, waitlistedAt: true, createdAt: true } }),
    client.eventGuest.findMany({ where: { eventId, status: "WAITING" }, select: { id: true, persons: true, waitlistedAt: true, createdAt: true } }),
  ]);
  return [
    ...members.map((m) => ({ kind: "member" as const, key: memberKey(m.userId), userId: m.userId, persons: 1 + m.guests, since: m.waitlistedAt ?? m.createdAt })),
    ...guests.map((g) => ({ kind: "guest" as const, key: guestKey(g.id), guestId: g.id, persons: g.persons, since: g.waitlistedAt ?? g.createdAt })),
  ];
}

export type Promoted = { userIds: string[]; guestIds: string[] };

/**
 * Freie Plätze an die Warteliste vergeben. Nach jeder Änderung aufrufen, die Platz schafft (Abmeldung,
 * weniger Personen, mehr Plätze); der stündliche Job fängt den Rest auf (z.B. gelöschte Konten).
 */
export async function promoteWaitlist(eventId: string, now: Date = new Date()): Promise<Promoted> {
  const promoted = await db.$transaction(async (tx): Promise<Promoted> => {
    await lockEvent(tx, eventId);
    const e = await tx.event.findUnique({ where: { id: eventId }, select: { capacity: true, isCancelled: true, rsvpEnabled: true, startsAt: true } });
    if (!e || !canPromote(e, now)) return { userIds: [], guestIds: [] };
    const waiting = await loadWaitlist(tx, eventId);
    if (!waiting.length) return { userIds: [], guestIds: [] };
    const picked = pickFromWaitlist(freeSeats(e.capacity, await countSeats(tx, eventId)), waiting);
    const userIds = picked.flatMap((p) => (p.kind === "member" ? [p.userId] : []));
    const guestIds = picked.flatMap((p) => (p.kind === "guest" ? [p.guestId] : []));
    if (userIds.length) await tx.eventRsvp.updateMany({ where: { eventId, userId: { in: userIds }, status: "WAIT" }, data: { status: "YES", waitlistedAt: null } });
    if (guestIds.length) await tx.eventGuest.updateMany({ where: { id: { in: guestIds }, status: "WAITING" }, data: { status: "CONFIRMED", waitlistedAt: null } });
    return { userIds, guestIds };
  });
  await tellPromoted(eventId, promoted);
  return promoted;
}

async function tellPromoted(eventId: string, p: Promoted) {
  for (const id of p.guestIds) await mailGuest(id, "promoted");
  if (!p.userIds.length) return;
  const ev = await db.event.findUnique({ where: { id: eventId }, select: { id: true, tenantId: true, title: true, startsAt: true, endsAt: true, allDay: true } });
  if (!ev) return;
  const vars = (locale: Parameters<typeof getT>[0]) => ({ title: ev.title, when: `${longDateL(ev.startsAt, locale)}, ${whenLabelL(ev, locale)}` });
  const t = getT("de");
  await notify({
    tenantId: ev.tenantId,
    userIds: p.userIds,
    // Thema «Erinnerungen» statt «Anlässe»: Wer nachrückt, rechnet nicht mehr damit und soll es im Standard auch per E-Mail erfahren.
    topic: "reminders",
    title: t("club.wait.notify.title", vars("de")),
    body: t("club.wait.notify.body", vars("de")),
    url: `/events/${ev.id}`,
    tag: `event:${ev.id}`,
    i18n: { title: "club.wait.notify.title", body: "club.wait.notify.body", localeVars: vars },
  });
}

/** An- und Abmeldungen Ausgetretener bei künftigen Anlässen entfernen: Sonst belegen sie weiter einen Platz. */
async function dropFormerMembers(now: Date) {
  const rows = await db.$queryRaw<Array<{ id: string }>>`
    SELECT r.id FROM EventRsvp r
    JOIN Event e ON e.id = r.eventId
    JOIN Membership m ON m.userId = r.userId AND m.tenantId = e.tenantId
    WHERE m.status = 'LEFT' AND e.startsAt > ${now} LIMIT 1000`;
  if (rows.length) await db.eventRsvp.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
}

/** Hintergrundjob (stündlich): Plätze vergeben, die ohne direkte Abmeldung frei wurden. */
export async function runWaitlistPromotions(now: Date = new Date()): Promise<number> {
  await dropFormerMembers(now);
  const events = await db.event.findMany({
    where: {
      startsAt: { gt: now }, isCancelled: false, rsvpEnabled: true, tenant: { deletedAt: null },
      OR: [{ rsvps: { some: { status: "WAIT" } } }, { publicGuests: { some: { status: "WAITING" } } }],
    },
    select: { id: true, tenantId: true },
    take: 500,
  });
  let n = 0;
  for (const e of events) {
    if (!(await isEventsModuleEnabled(e.tenantId))) continue;
    const p = await promoteWaitlist(e.id, now);
    n += p.userIds.length + p.guestIds.length;
  }
  return n;
}
