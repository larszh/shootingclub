import "server-only";
import { db } from "@/lib/db";
import type { AppContext } from "@/lib/tenant";
import { safeJson } from "@/lib/utils";
import { computeSlots } from "./availability";
import { bookingAccess } from "@/modules/sharing/logic";
import { accessStatusWhere } from "@/lib/membership-access";
import { PAY_MINUTES } from "./guest";
import { bookingUnits } from "./pricing";
import { DEFAULT_DURATIONS, DEFAULT_OPENING_HOURS, durationOptionSchema, openingHoursSchema, type DurationOption, type OpeningHours } from "./types";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { displayEmail } from "@/modules/members/types";

/** Datenbank-Client oder offene Transaktion. */
export type DbClient = typeof db | Prisma.TransactionClient;

type TenantCtx = AppContext & { tenant: NonNullable<AppContext["tenant"]> };

export type BookingSettingsView = {
  currency: string;
  slotStepMinutes: number;
  durationOptions: DurationOption[];
  openingHours: OpeningHours;
  approvalRequired: boolean;
  allowInvoice: boolean;
  allowOnline: boolean;
  onlineProvider: string;
  lastMinuteDiscountPercent: number;
  lastMinuteWindowHours: number;
  minLeadMinutes: number;
  maxAdvanceDays: number;
  cancellationHours: number;
  /** Online Bezahltes beim Stornieren durch das Mitglied automatisch zurückerstatten. */
  autoRefund: boolean;
  invoiceDueDays: number;
  invoicePrefix: string;
  invoiceNote: string | null;
  /** Preise pro Person (Preistabelle in den Dauer-Optionen). */
  personPricing: boolean;
  /** Standard-Höchstzahl Personen pro Buchung. */
  maxPersons: number;
  /** Pauschalbuchung belegt die ganze Ressource. */
  flatExclusive: boolean;
  /** Jede Person belegt einen Platz der Kapazität. */
  capacityPerPerson: boolean;
  /** Reservieren ohne Konto (öffentlicher Link). */
  guestEnabled: boolean;
  guestToken: string | null;
  guestApproval: boolean;
  guestOnline: boolean;
  guestOnsite: boolean;
  guestInfo: string | null;
  exists: boolean;
};

export async function getBookingSettings(tenantId: string): Promise<BookingSettingsView> {
  const s = await db.bookingSettings.findUnique({ where: { tenantId } });
  if (!s) {
    return {
      currency: "CHF", slotStepMinutes: 30, durationOptions: DEFAULT_DURATIONS, openingHours: DEFAULT_OPENING_HOURS,
      approvalRequired: false, allowInvoice: true, allowOnline: false, onlineProvider: "NONE",
      lastMinuteDiscountPercent: 0, lastMinuteWindowHours: 24, minLeadMinutes: 60, maxAdvanceDays: 60, cancellationHours: 24, autoRefund: false,
      invoiceDueDays: 30, invoicePrefix: "R-", invoiceNote: null,
      personPricing: false, maxPersons: 1, flatExclusive: true, capacityPerPerson: false,
      guestEnabled: false, guestToken: null, guestApproval: true, guestOnline: true, guestOnsite: true, guestInfo: null, exists: false,
    };
  }
  const d = z.array(durationOptionSchema).safeParse(safeJson(s.durationOptionsJson, []));
  const oh = openingHoursSchema.safeParse(safeJson(s.openingHoursJson, {}));
  return {
    ...s,
    maxPersons: Math.max(1, s.maxPersons),
    durationOptions: d.success && d.data.length ? d.data : DEFAULT_DURATIONS,
    openingHours: oh.success ? oh.data : DEFAULT_OPENING_HOURS,
    exists: true,
  };
}

export type ResourceView = {
  id: string; name: string; description: string | null; kind: string; capacity: number; isActive: boolean; sortOrder: number;
  /** Auch ohne Konto buchbar (öffentlicher Link). */
  guestBookable: boolean;
  /** Abweichende Höchstzahl Personen (null = Vereinsstandard). */
  maxPersons: number | null;
  durationOptions: DurationOption[] | null;
};

export function toResourceView(r: { id: string; name: string; description: string | null; kind: string; capacity: number; maxPersons: number | null; isActive: boolean; guestBookable: boolean; sortOrder: number; durationOptionsJson: string | null }): ResourceView {
  const d = r.durationOptionsJson ? z.array(durationOptionSchema).safeParse(safeJson(r.durationOptionsJson, [])) : null;
  return {
    id: r.id, name: r.name, description: r.description, kind: r.kind, capacity: r.capacity, isActive: r.isActive, guestBookable: r.guestBookable, sortOrder: r.sortOrder,
    maxPersons: r.maxPersons && r.maxPersons > 0 ? r.maxPersons : null,
    durationOptions: d && d.success && d.data.length ? d.data : null,
  };
}

export async function listResources(tenantId: string, opts?: { includeInactive?: boolean }) {
  const rows = await db.resource.findMany({ where: { tenantId, ...(opts?.includeInactive ? {} : { isActive: true }) }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  return rows.map(toResourceView);
}

export async function getResource(tenantId: string, id: string) {
  const r = await db.resource.findUnique({ where: { id } });
  return r && r.tenantId === tenantId ? toResourceView(r) : null;
}

/**
 * Verfallene Online-Buchungen ohne Zahlung freigeben (lazy, beim Lesen). Ohne Freigabe bleiben ab der
 * Buchung 30 Minuten, nach einer Freigabe gilt `payBy` (siehe payDeadline). Buchungen mit einem gerade
 * laufenden Checkout bleiben bestehen; fehlgeschlagene Zahlungen geben den Platz ebenfalls frei.
 */
export async function expireUnpaidOnlineBookings(tenantId: string) {
  const where = unpaidOnlineWhere(new Date());
  const due = await db.booking.findMany({ where: { tenantId, ...where }, select: { id: true, guestToken: true } });
  if (!due.length) return;
  await db.booking.updateMany({
    where: { id: { in: due.map((b) => b.id) }, ...where },
    data: { status: "CANCELLED", cancelledAt: new Date(), paymentStatus: "NOT_REQUIRED", adminNote: "Automatisch storniert: Online-Zahlung nicht abgeschlossen." },
  });
  const guests = due.filter((b) => b.guestToken);
  if (guests.length) {
    // Dynamischer Import: Dieses Modul liest selbst aus queries.
    const { mailBookingGuest } = await import("./public-service");
    for (const b of guests) await mailBookingGuest(b.id, "expired", { dedupeKey: `booking-guest-expired:${b.id}` });
  }
}

function unpaidOnlineWhere(now: Date) {
  const cutoff = new Date(now.getTime() - PAY_MINUTES * 60_000);
  return {
    status: "CONFIRMED",
    paymentMethod: "ONLINE",
    paymentStatus: { in: ["UNPAID", "PENDING", "FAILED"] },
    OR: [{ payBy: { lt: now } }, { payBy: null, confirmedAt: { lt: cutoff } }, { payBy: null, confirmedAt: null, createdAt: { lt: cutoff } }],
    payments: { none: { status: "PENDING", createdAt: { gte: cutoff } } },
  } satisfies Prisma.BookingWhereInput;
}

/** Hintergrundjob: verfallene Reservationen aller Vereine, damit Personen ohne Konto rechtzeitig Bescheid bekommen. */
export async function expireAllUnpaidBookings(): Promise<number> {
  const tenants = await db.booking.findMany({ where: unpaidOnlineWhere(new Date()), select: { tenantId: true }, distinct: ["tenantId"] });
  for (const x of tenants) await expireUnpaidOnlineBookings(x.tenantId);
  return tenants.length;
}

/**
 * Verfügbare Startzeiten eines Tages. Mit `bypassLimits` (Verwaltung) gelten Vorlauf und
 * Vorausbuchungsgrenze nicht; Öffnungszeiten, Sperrzeiten und Kapazität bleiben verbindlich.
 * Rückwirkende Erfassung ist dann bis 30 Tage zurück möglich.
 * `requestedUnits`: benötigte Kapazitätseinheiten der Anfrage (Summe der Einheiten überlappender Buchungen
 * plus Anfrage darf die Kapazität nicht übersteigen).
 */
export async function getSlotsForDay(tenantId: string, resource: ResourceView, settings: BookingSettingsView, dateStr: string, durationMinutes: number, opts?: { bypassLimits?: boolean; client?: DbClient; requestedUnits?: number }) {
  const client = opts?.client ?? db;
  const dayStart = new Date(`${dateStr}T00:00:00Z`);
  const dayEnd = new Date(dayStart.getTime() + 48 * 3_600_000);
  const windowStart = new Date(dayStart.getTime() - 24 * 3_600_000);
  const [bookings, blocks] = await Promise.all([
    client.booking.findMany({ where: { resourceId: resource.id, status: { in: ["PENDING", "CONFIRMED"] }, startsAt: { lt: dayEnd }, endsAt: { gt: windowStart } }, select: { startsAt: true, endsAt: true, units: true, persons: true, isFlatRate: true } }),
    client.resourceBlock.findMany({ where: { tenantId, OR: [{ resourceId: null }, { resourceId: resource.id }], startsAt: { lt: dayEnd }, endsAt: { gt: windowStart } }, select: { startsAt: true, endsAt: true } }),
  ]);
  return computeSlots({
    dateStr, durationMinutes, slotStepMinutes: settings.slotStepMinutes, openingHours: settings.openingHours, capacity: resource.capacity,
    requestedUnits: opts?.requestedUnits ?? 1,
    minLeadMinutes: opts?.bypassLimits ? -30 * 24 * 60 : settings.minLeadMinutes,
    maxAdvanceDays: opts?.bypassLimits ? 730 : settings.maxAdvanceDays,
    // Gespeicherte Einheiten gegen die aktuelle Konfiguration prüfen: Wird die Kapazität später erhöht
    // oder «Jede Person belegt einen Platz» eingeschaltet, belegen bestehende Buchungen (z.B. Pauschal
    // für den ganzen Raum) weiterhin mindestens so viel, wie sie nach heutigen Regeln belegen würden.
    bookings: bookings.map((b) => ({ startsAt: b.startsAt, endsAt: b.endsAt, units: Math.max(b.units, bookingUnits(b, resource.capacity, settings)) })),
    blocks,
  });
}

const bookingInclude = {
  resource: { select: { id: true, name: true, kind: true } },
  tenant: { select: { id: true, name: true, slug: true } },
  user: { select: { id: true, name: true, email: true, avatarPath: true, updatedAt: true, street: true, zip: true, city: true } },
  invoice: true,
  payments: { orderBy: { createdAt: "desc" as const }, include: { refunds: { select: { status: true, amountCents: true } } } },
};

/**
 * Eigene Buchungen: im aktiven Verein und auf gemeinsamen Anlagen anderer Vereine, die über den
 * aktiven Verein (Partnerverein) gebucht wurden.
 */
export async function listMyBookings(ctx: TenantCtx) {
  await expireUnpaidOnlineBookings(ctx.tenant.id);
  return db.booking.findMany({
    where: { userId: ctx.user.id, OR: [{ tenantId: ctx.tenant.id }, { viaTenantId: ctx.tenant.id }] },
    include: bookingInclude,
    orderBy: { startsAt: "desc" },
    take: 100,
  });
}

/**
 * Buchungen des Vereins. Standard: PENDING nach Eingang (älteste zuerst), sonst neueste Startzeit
 * zuerst. `order: "asc"` liefert die nächsten Termine zuerst (z.B. «Kommende Buchungen» ab `from`,
 * sonst schneiden Serien mit vielen Terminen die nächsten weg). `openInvoice` filtert in der
 * Datenbank auf offene Rechnungen statt auf einem Ausschnitt.
 */
export async function listTenantBookings(tenantId: string, opts?: { status?: string; from?: Date; limit?: number; order?: "asc" | "desc"; openInvoice?: boolean }) {
  await expireUnpaidOnlineBookings(tenantId);
  return db.booking.findMany({
    where: {
      tenantId,
      ...(opts?.status ? { status: opts.status } : {}),
      ...(opts?.from ? { startsAt: { gte: opts.from } } : {}),
      ...(opts?.openInvoice ? { invoice: { status: "OPEN" } } : {}),
    },
    include: bookingInclude,
    orderBy: opts?.order ? { startsAt: opts.order } : opts?.status === "PENDING" ? { createdAt: "asc" } : { startsAt: "desc" },
    take: opts?.limit ?? 200,
  });
}

/**
 * Buchung für Detail, Rechnung und Kalenderdatei. Sichtbar für das buchende Mitglied und die
 * Verwaltung des Eigentümers; Buchungen über einen Partnerverein zusätzlich nur für das buchende
 * Mitglied selbst (ohne Mitgliedschaft beim Eigentümer), siehe bookingAccess.
 */
export async function getBooking(ctx: TenantCtx, id: string) {
  if (typeof id !== "string" || !id || id.length > 40) return null;
  const b = await db.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!b) return null;
  const access = bookingAccess(b, { userId: ctx.user.id, activeTenantId: ctx.tenant.id, canManageActive: ctx.can("tenant.manage") });
  if (!access) return null;
  return { ...b, isOwner: b.userId === ctx.user.id, isGuest: access === "guest", isOwnerAdmin: b.tenantId === ctx.tenant.id && ctx.can("tenant.manage") };
}
export type BookingView = NonNullable<Awaited<ReturnType<typeof getBooking>>>;
export type BookingRow = Awaited<ReturnType<typeof listMyBookings>>[number];

export async function listBlocks(tenantId: string) {
  return db.resourceBlock.findMany({ where: { tenantId, endsAt: { gte: new Date() } }, include: { resource: { select: { name: true } } }, orderBy: { startsAt: "asc" } });
}

export async function listProviderConfigs(tenantId: string) {
  return db.paymentProviderConfig.findMany({ where: { tenantId }, select: { provider: true, enabled: true, updatedAt: true } });
}

export async function bookingStats(tenantId: string) {
  const now = new Date();
  const [pending, upcoming, unpaidInvoices] = await Promise.all([
    db.booking.count({ where: { tenantId, status: "PENDING" } }),
    db.booking.count({ where: { tenantId, status: "CONFIRMED", startsAt: { gte: now } } }),
    db.invoice.count({ where: { tenantId, status: "OPEN" } }),
  ]);
  return { pending, upcoming, unpaidInvoices };
}

/** Teilt Buchungen in kommende (aktiv) und vergangene/beendete. */
export function partitionBookings<T extends { endsAt: Date; status: string; startsAt: Date }>(list: T[]) {
  const now = Date.now();
  const upcoming = list.filter((b) => b.endsAt.getTime() >= now && ["PENDING", "CONFIRMED"].includes(b.status)).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const past = list.filter((b) => !upcoming.includes(b));
  return { upcoming, past };
}

/** Stornierbarkeit einer Buchung aus Sicht des Aufrufers. */
export function cancellationInfo(b: { startsAt: Date; status: string }, cancellationHours: number, isAdmin: boolean) {
  const active = ["PENDING", "CONFIRMED"].includes(b.status);
  const hoursAhead = (b.startsAt.getTime() - Date.now()) / 3_600_000;
  return { active, canCancel: active && (isAdmin || hoursAhead >= cancellationHours) };
}

/** Mitglieder des Vereins für die Auswahl «Buchung für Mitglied erfassen». */
export async function listMembersForBooking(tenantId: string) {
  const rows = await db.membership.findMany({
    // Ausgetretene und gelöschte Konten nicht zur Auswahl anbieten.
    where: { tenantId, status: accessStatusWhere(), user: { deletedAt: null } },
    include: { user: { select: { id: true, name: true, email: true, avatarPath: true, updatedAt: true } } },
    orderBy: { user: { name: "asc" } },
  });
  return rows.map((m) => ({ userId: m.user.id, name: m.user.name, email: displayEmail(m.user.email) ?? "", avatarPath: m.user.avatarPath, updatedAt: m.user.updatedAt, memberNumber: m.memberNumber }));
}

/** Buchungen und Sperrzeiten in einem Zeitfenster (Kalender der Verwaltung). */
export async function listCalendarItems(tenantId: string, from: Date, to: Date) {
  await expireUnpaidOnlineBookings(tenantId);
  const [bookings, blocks] = await Promise.all([
    db.booking.findMany({
      where: { tenantId, status: { in: ["PENDING", "CONFIRMED"] }, startsAt: { lt: to }, endsAt: { gt: from } },
      include: { user: { select: { id: true, name: true, avatarPath: true, updatedAt: true } } },
      orderBy: { startsAt: "asc" },
    }),
    db.resourceBlock.findMany({ where: { tenantId, startsAt: { lt: to }, endsAt: { gt: from } }, orderBy: { startsAt: "asc" } }),
  ]);
  return { bookings, blocks };
}

/** Buchungen eines Zeitraums für den CSV-Export (alle Status). */
export async function listBookingsForExport(tenantId: string, from: Date, to: Date) {
  return db.booking.findMany({
    where: { tenantId, startsAt: { gte: from, lt: to } },
    include: { resource: { select: { name: true } }, user: { select: { name: true, email: true } }, invoice: { select: { number: true, status: true, reference: true } } },
    orderBy: { startsAt: "asc" },
    take: 20_000,
  });
}

/** Letzte Buchung eines Mitglieds für «Wiederholen» (nur eigene, im aktiven Verein). */
export async function getRepeatSource(ctx: TenantCtx, bookingId: string) {
  const b = await db.booking.findUnique({ where: { id: bookingId }, select: { id: true, tenantId: true, userId: true, resourceId: true, durationMinutes: true, startsAt: true, persons: true } });
  if (!b || b.tenantId !== ctx.tenant.id || b.userId !== ctx.user.id) return null;
  return b;
}
