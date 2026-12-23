"use server";

import { requireModule, requirePermission } from "@/lib/tenant";
import { getBookingSettings, getResource, getSlotsForDay, expireUnpaidOnlineBookings } from "./queries";
import { maxPersonsFor, planRequest, quoteWithRules, type PriceQuote } from "./pricing";
import { loadActivePriceRules, memberBooker } from "./price-rule-queries";
import { isCalendarDate } from "./types";
import { loadBookingWindows } from "@/modules/range/booking-window";
import { applyWindowsToSlots, type DayWindows } from "@/modules/range/logic";

export type SlotDto = PriceQuote & {
  time: string; available: boolean; reason?: string;
  /** Freie Plätze im Zeitfenster (nur sinnvoll, wenn jede Person einen Platz belegt). */
  remaining: number;
};

export type SlotsResult = {
  slots: SlotDto[]; error?: string; maxPersons?: number;
  /** Bewilligte Schiesszeiten des Tages (Modul «Standbetrieb»), null wenn keine gelten. Text: windowHintLabel(). */
  windowHint?: DayWindows | null;
  /** Anzahl Zeiten ausserhalb der Schiesszeiten. */
  outsideWindow?: number;
  /** Zeiten ausserhalb der Schiesszeiten bleiben wählbar (Verwaltung, Buchung erhält einen Vermerk). */
  windowOverride?: boolean;
};

/** Schiesszeiten: wie createBookingAction prüft (Mitglieder abgewiesen, Verwaltung mit Vermerk). */
type WindowMode = { block: boolean } | null;

async function slotsFor(tenantId: string, resourceId: string, dateStr: string, durationMinutes: number, persons: number, bypassLimits: boolean, windowMode: WindowMode, bookerUserId: string | null): Promise<SlotsResult> {
  if (!isCalendarDate(dateStr)) return { slots: [], error: "Ungültiges Datum" };
  if (typeof resourceId !== "string" || !Number.isFinite(durationMinutes)) return { slots: [], error: "Ungültige Eingabe" };
  if (!Number.isInteger(persons) || persons < 1) return { slots: [], error: "Ungültige Anzahl Personen" };
  const [settings, resource] = await Promise.all([getBookingSettings(tenantId), getResource(tenantId, resourceId)]);
  if (!resource) return { slots: [], error: "Ressource nicht gefunden" };
  const option = (resource.durationOptions ?? settings.durationOptions).find((o) => o.minutes === durationMinutes);
  if (!option) return { slots: [], error: "Dauer nicht verfügbar" };
  const maxPersons = maxPersonsFor(resource, settings);
  if (persons > maxPersons) return { slots: [], error: `Höchstens ${maxPersons} ${maxPersons === 1 ? "Person" : "Personen"} pro Buchung`, maxPersons };
  const plan = planRequest(option, resource, settings, persons);
  await expireUnpaidOnlineBookings(tenantId);
  const raw = await getSlotsForDay(tenantId, resource, settings, dateStr, durationMinutes, { bypassLimits, requestedUnits: plan.units });
  const windowed = windowMode
    ? applyWindowsToSlots(await loadBookingWindows(tenantId, resource.id), resource.id, dateStr, raw, windowMode.block)
    : { slots: raw, windows: null, outside: 0 };
  const slots = windowed.slots;
  const [rules, booker] = await Promise.all([loadActivePriceRules(tenantId), memberBooker(tenantId, bookerUserId)]);
  return {
    maxPersons,
    windowHint: windowed.windows,
    outsideWindow: windowed.outside,
    windowOverride: !!windowMode && !windowMode.block && windowed.outside > 0,
    slots: slots.map((s) => {
      const q = quoteWithRules(option, { resourceId: resource.id, startsAt: s.startsAt, persons: plan.persons, booker }, settings, rules);
      return { time: s.time, available: s.available, reason: s.reason, remaining: s.remaining, ...q };
    }),
  };
}

export async function fetchSlotsAction(resourceId: string, dateStr: string, durationMinutes: number, persons = 1): Promise<SlotsResult> {
  const ctx = await requireModule("bookings");
  const windowMode = ctx.hasModule("range") ? { block: !ctx.can("tenant.manage") } : null;
  return slotsFor(ctx.tenant.id, resourceId, dateStr, durationMinutes, persons, false, windowMode, ctx.user.id);
}

/**
 * Wie fetchSlotsAction, aber für die Verwaltung ohne Vorlauf- und Vorausbuchungsgrenze. Preise gelten
 * für das gewählte Mitglied (`memberUserId`); ohne Mitglied nur Preisregeln für alle.
 */
export async function fetchAdminSlotsAction(resourceId: string, dateStr: string, durationMinutes: number, persons = 1, memberUserId: string | null = null): Promise<SlotsResult> {
  const ctx = await requirePermission("tenant.manage");
  if (!ctx.hasModule("bookings")) return { slots: [], error: "Modul nicht aktiv" };
  const windowMode = ctx.hasModule("range") ? { block: false } : null;
  return slotsFor(ctx.tenant.id, resourceId, dateStr, durationMinutes, persons, true, windowMode, typeof memberUserId === "string" && memberUserId.length <= 40 ? memberUserId || null : null);
}
