import "server-only";
import { randomBytes } from "node:crypto";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { appUrl, enqueueMail, renderMail } from "@/lib/mail";
import { getT, normalizeLocale, type Locale } from "@/lib/i18n";
import { addDays, zurichParts, zurichToUtc } from "@/lib/time";
import { isEventsModuleEnabled } from "./queries";
import { longDateL, whenLabelL } from "./ui/i18n";
import { freeSeats, guestManagePath, isTokenLike, publicEventState, retentionCutoff, type GuestInput, type PublicEventState } from "./public";

type Tx = Prisma.TransactionClient;

/** Kurzer, nicht erratbarer Token (96 Bit), damit der QR-Code grob und gut lesbar bleibt. */
export function newPublicToken() {
  return randomBytes(12).toString("base64url");
}
const newManageToken = () => randomBytes(24).toString("base64url");

const eventSelect = {
  id: true, tenantId: true, title: true, description: true, kind: true, startsAt: true, endsAt: true, allDay: true, location: true,
  rsvpEnabled: true, capacity: true, rsvpDeadline: true, isCancelled: true, publicSignup: true, publicToken: true, updatedAt: true, createdAt: true,
} as const;
const tenantSelect = { id: true, name: true, logoPath: true, brandColor: true, brandColor2: true, defaultLocale: true, website: true, replyToEmail: true, updatedAt: true, deletedAt: true } as const;

/** Anlass zum öffentlichen Link; null, wenn es ihn nicht gibt, der Verein gelöscht oder das Modul aus ist. */
export const findPublicEvent = cache(async (token: string) => {
  if (!isTokenLike(token)) return null;
  const e = await db.event.findUnique({ where: { publicToken: token }, select: { ...eventSelect, tenant: { select: tenantSelect } } });
  if (!e || e.tenant.deletedAt || !(await isEventsModuleEnabled(e.tenantId))) return null;
  return e;
});
export type PublicEvent = NonNullable<Awaited<ReturnType<typeof findPublicEvent>>>;

/** Belegte Plätze: Zusagen der Mitglieder samt Begleitung und Anmeldungen ohne Konto. */
export async function countSeats(client: Tx | typeof db, eventId: string, opts: { exceptUserId?: string; exceptGuestId?: string } = {}): Promise<number> {
  const [members, guests] = await Promise.all([
    client.eventRsvp.aggregate({
      where: { eventId, status: "YES", ...(opts.exceptUserId ? { NOT: { userId: opts.exceptUserId } } : {}) },
      _count: { _all: true },
      _sum: { guests: true },
    }),
    client.eventGuest.aggregate({
      where: { eventId, status: "CONFIRMED", ...(opts.exceptGuestId ? { NOT: { id: opts.exceptGuestId } } : {}) },
      _sum: { persons: true },
    }),
  ]);
  return members._count._all + (members._sum.guests ?? 0) + (guests._sum.persons ?? 0);
}

/** Zeile sperren, damit parallele Anmeldungen die Kapazität nicht gemeinsam überschreiten. */
export async function lockEvent(tx: Tx, eventId: string) {
  await tx.$queryRaw`SELECT id FROM \`Event\` WHERE id = ${eventId} FOR UPDATE`;
}

export type GuestFailure = { ok: false; code: Exclude<PublicEventState, "open"> | "seats" | "duplicate" | "notFound"; free?: number };
export type SignUpResult = { ok: true; guestId: string; manageToken: string; existing: boolean; waiting: boolean } | GuestFailure;

/**
 * Trägt eine Person ohne Konto ein. Besteht mit derselben E-Mail schon eine Anmeldung, bleibt sie
 * unverändert (`existing`): Sonst könnte jeder mit einer fremden Adresse deren Anmeldung ändern.
 * `source: "CLUB"`: vom Verein eingetragen, auch nach der Frist oder ohne öffentlichen Link möglich.
 * `waitlist`: Reicht der Platz nicht, kommt die Anmeldung auf die Warteliste statt abgelehnt zu werden.
 */
export async function signUpGuest(eventId: string, input: GuestInput, opts: { locale: Locale; source: "PUBLIC" | "CLUB"; waitlist?: boolean; now?: Date }): Promise<SignUpResult> {
  const now = opts.now ?? new Date();
  return db.$transaction(async (tx): Promise<SignUpResult> => {
    await lockEvent(tx, eventId);
    const e = await tx.event.findUnique({ where: { id: eventId }, select: eventSelect });
    if (!e) return { ok: false, code: "notFound" };
    const existing = input.email ? await tx.eventGuest.findUnique({ where: { eventId_email: { eventId, email: input.email } } }) : null;
    if (existing && existing.status !== "CANCELLED") {
      return opts.source === "CLUB" ? { ok: false, code: "duplicate" } : { ok: true, guestId: existing.id, manageToken: existing.manageToken, existing: true, waiting: existing.status === "WAITING" };
    }
    const free = freeSeats(e.capacity, await countSeats(tx, eventId));
    const state = opts.source === "CLUB" ? (e.isCancelled ? "cancelled" : free !== null && free < 1 ? "full" : "open") : publicEventState(e, free, now);
    if (state !== "open" && !(state === "full" && opts.waitlist)) return { ok: false, code: state };
    const waiting = free !== null && input.persons > free;
    if (waiting && !opts.waitlist) return { ok: false, code: "seats", free };
    const data = {
      name: input.name, phone: input.phone ?? null, persons: input.persons, note: input.note ?? null, locale: opts.locale,
      status: waiting ? "WAITING" : "CONFIRMED", waitlistedAt: waiting ? now : null, source: opts.source, cancelledAt: null, manageToken: newManageToken(),
    };
    const g = existing
      ? await tx.eventGuest.update({ where: { id: existing.id }, data })
      : await tx.eventGuest.create({ data: { ...data, tenantId: e.tenantId, eventId, email: input.email ?? null } });
    return { ok: true, guestId: g.id, manageToken: g.manageToken, existing: false, waiting };
  });
}

/** Anmeldung zum persönlichen Link (aus der Bestätigungsmail). */
export const findGuest = cache(async (manageToken: string) => {
  if (!isTokenLike(manageToken)) return null;
  const g = await db.eventGuest.findUnique({ where: { manageToken }, include: { event: { select: { ...eventSelect, tenant: { select: tenantSelect } } } } });
  if (!g || g.anonymizedAt || g.event.tenant.deletedAt || !(await isEventsModuleEnabled(g.tenantId))) return null;
  return g;
});
export type GuestView = NonNullable<Awaited<ReturnType<typeof findGuest>>>;

/** Angaben ändern (nur solange die Anmeldung offen ist; volle Anlässe zählen die eigenen Plätze nicht mit). */
export async function updateGuest(guestId: string, input: Omit<GuestInput, "email">, now: Date = new Date()): Promise<{ ok: true } | GuestFailure> {
  const found = await db.eventGuest.findUnique({ where: { id: guestId }, select: { eventId: true } });
  if (!found) return { ok: false, code: "notFound" };
  return db.$transaction(async (tx): Promise<{ ok: true } | GuestFailure> => {
    await lockEvent(tx, found.eventId);
    const g = await tx.eventGuest.findUnique({ where: { id: guestId }, include: { event: { select: eventSelect } } });
    if (!g || g.status === "CANCELLED") return { ok: false, code: "notFound" };
    const free = freeSeats(g.event.capacity, await countSeats(tx, g.eventId, { exceptGuestId: g.id }));
    // Eigene Plätze sind schon belegt: weniger oder gleich viele Personen gehen immer.
    const state = publicEventState({ ...g.event, publicSignup: g.event.publicSignup || g.source === "CLUB" }, null, now);
    if (state !== "open") return { ok: false, code: state };
    // Auf der Warteliste ist noch nichts belegt: dort darf die Anzahl frei geändert werden.
    if (g.status === "CONFIRMED" && input.persons > g.persons && free !== null && input.persons > free) return { ok: false, code: "seats", free };
    await tx.eventGuest.update({ where: { id: g.id }, data: { name: input.name, phone: input.phone ?? null, persons: input.persons, note: input.note ?? null } });
    return { ok: true };
  });
}

export async function cancelGuest(where: Prisma.EventGuestWhereInput) {
  const res = await db.eventGuest.updateMany({ where: { ...where, status: { in: ["CONFIRMED", "WAITING"] } }, data: { status: "CANCELLED", cancelledAt: new Date(), waitlistedAt: null } });
  return res.count > 0;
}

// ---------------------------------------------------------------------------
// Mails an Angemeldete ohne Konto
// ---------------------------------------------------------------------------

export type GuestMailKind = "confirm" | "again" | "changed" | "cancelled" | "restored" | "reminder" | "removed" | "waiting" | "promoted";

/** Mail an eine angemeldete Person in ihrer Sprache. Ohne E-Mail-Adresse passiert nichts. Wirft nie. */
export async function mailGuest(guestId: string, kind: GuestMailKind, dedupeKey?: string): Promise<boolean> {
  try {
    const g = await db.eventGuest.findUnique({ where: { id: guestId }, include: { event: { select: eventSelect }, tenant: { select: tenantSelect } } });
    if (!g?.email || g.tenant.deletedAt) return false;
    const locale = normalizeLocale(g.locale);
    const t = getT(locale);
    const e = g.event;
    const vars = { title: e.title, club: g.tenant.name, name: g.name, date: longDateL(e.startsAt, locale) };
    const facts = [
      e.title,
      `${longDateL(e.startsAt, locale)}, ${whenLabelL(e, locale)}`,
      e.location,
      t(`club.guest.persons.${g.persons === 1 ? "one" : "other"}`, { n: g.persons }),
    ].filter(Boolean).join("\n");
    const withLink = kind !== "cancelled" && kind !== "removed";
    const { html, text } = renderMail({
      locale,
      title: t(`club.guest.mail.${kind}.title`, vars),
      paragraphs: [`${t("mail.greeting", { name: g.name })},`, t(`club.guest.mail.${kind}.text`, vars), facts, ...(withLink ? [t("club.guest.mail.manage")] : [])],
      button: withLink ? { label: t("club.guest.mail.button"), url: appUrl(guestManagePath(g.manageToken)) } : undefined,
      footer: t(withLink ? "club.guest.mail.footer" : "club.guest.mail.footerPlain", vars),
      tenantName: g.tenant.name,
      accent: g.tenant.brandColor ?? undefined,
    });
    const row = await enqueueMail({ tenantId: g.tenantId, kind: "event-guest", to: g.email, toName: g.name, subject: t(`club.guest.mail.${kind}.subject`, vars).slice(0, 180), text, html, dedupeKey });
    return row !== null;
  } catch (e) {
    console.error("[anlässe] Mail an Angemeldete fehlgeschlagen:", e instanceof Error ? e.message : e);
    return false;
  }
}

/** Alle Angemeldeten ohne Konto eines Anlasses informieren (Absage, Verschiebung). */
export async function mailEventGuests(eventId: string, kind: "changed" | "cancelled" | "restored") {
  const guests = await db.eventGuest.findMany({ where: { eventId, status: { in: ["CONFIRMED", "WAITING"] }, email: { not: null } }, select: { id: true } });
  for (const g of guests) await mailGuest(g.id, kind);
  return guests.length;
}

/**
 * Hintergrundjob (stündlich): Erinnerung am Vortag zwischen 10 und 20 Uhr. Wer sich erst an diesem
 * Tag angemeldet hat, bekommt keine (die Bestätigung ist noch frisch). Doppelte verhindert dedupeKey.
 */
export async function runEventGuestReminders(now: Date = new Date()): Promise<number> {
  const { dateStr: today, timeStr } = zurichParts(now);
  const hour = Number(timeStr.slice(0, 2));
  if (hour < 10 || hour >= 20) return 0;
  const tomorrow = addDays(today, 1);
  const guests = await db.eventGuest.findMany({
    where: {
      status: "CONFIRMED", email: { not: null }, createdAt: { lt: zurichToUtc(today, "00:00") }, tenant: { deletedAt: null },
      event: { isCancelled: false, startsAt: { gte: zurichToUtc(tomorrow, "00:00"), lt: zurichToUtc(addDays(tomorrow, 1), "00:00") } },
    },
    select: { id: true, tenantId: true },
    take: 5000,
  });
  const moduleOn = new Map<string, boolean>();
  let sent = 0;
  for (const g of guests) {
    let on = moduleOn.get(g.tenantId);
    if (on === undefined) moduleOn.set(g.tenantId, (on = await isEventsModuleEnabled(g.tenantId)));
    if (on && (await mailGuest(g.id, "reminder", `event-guest-reminder:${g.id}:${tomorrow}`))) sent++;
  }
  return sent;
}

/** Name, Kontaktangaben und Bemerkung 90 Tage nach dem Anlass löschen; die Anzahl Personen bleibt. */
export async function anonymizeOldGuests(now: Date = new Date()): Promise<number> {
  const res = await db.eventGuest.updateMany({
    where: { anonymizedAt: null, event: { startsAt: { lt: retentionCutoff(now) } } },
    data: { name: "–", email: null, phone: null, note: null, anonymizedAt: now },
  });
  return res.count;
}
