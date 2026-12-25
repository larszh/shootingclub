import "server-only";
import { expireUnpaidOnlineBookings, getSlotsForDay } from "@/modules/bookings/queries";
import { maxPersonsFor, planRequest, quoteWithRules } from "@/modules/bookings/pricing";
import { loadActivePriceRules } from "@/modules/bookings/price-rule-queries";
import { isCalendarDate } from "@/modules/bookings/types";
import type { SlotsResult } from "@/modules/bookings/slot-actions";
import { loadBookingWindows } from "@/modules/range/booking-window";
import { applyWindowsToSlots } from "@/modules/range/logic";
import { applyPriceFactor } from "./logic";
import type { GuestShare } from "./queries";
import type { Booker } from "@/modules/bookings/price-rules";
import type { TFunction } from "@/lib/i18n/core";

/** Was guestSlots von der Anlage wissen muss (auch für den öffentlichen Link ohne Konto). */
export type SlotSource = Pick<GuestShare, "resource" | "settings" | "ownerHasRange" | "priceFactorPercent"> & { owner: { id: string } };

/**
 * Freie Zeiten einer geteilten Ressource für ein Mitglied eines Partnervereins. Es gelten alle
 * Regeln des Eigentümers (Öffnungszeiten, Vorlauf, Vorausbuchung, Sperrzeiten, Kapazität und, mit
 * Modul «Standbetrieb», die bewilligten Schiesszeiten). Preise mit den Preisregeln des Eigentümers und dem Faktor der Freigabe.
 * Gibt nur Zeiten und Gründe zurück, keine Angaben zu anderen Buchungen.
 * Fehlertexte bleiben Deutsch (der Buchungsassistent übersetzt sie wie bei eigenen Ressourcen),
 * die Preisangabe «Partnertarif» kommt in der Sprache von `t`.
 */
export async function guestSlots(g: SlotSource, dateStr: string, durationMinutes: number, persons: number, t?: TFunction, booker: Booker = { kind: "PARTNER" }): Promise<SlotsResult> {
  if (!isCalendarDate(dateStr)) return { slots: [], error: "Ungültiges Datum" };
  if (!Number.isFinite(durationMinutes)) return { slots: [], error: "Ungültige Eingabe" };
  if (!Number.isInteger(persons) || persons < 1) return { slots: [], error: "Ungültige Anzahl Personen" };
  const { resource, settings, owner } = g;
  const option = (resource.durationOptions ?? settings.durationOptions).find((o) => o.minutes === durationMinutes);
  if (!option) return { slots: [], error: "Dauer nicht verfügbar" };
  const maxPersons = maxPersonsFor(resource, settings);
  if (persons > maxPersons) return { slots: [], error: `Höchstens ${maxPersons} ${maxPersons === 1 ? "Person" : "Personen"} pro Buchung`, maxPersons };
  const plan = planRequest(option, resource, settings, persons);
  await expireUnpaidOnlineBookings(owner.id);
  const raw = await getSlotsForDay(owner.id, resource, settings, dateStr, durationMinutes, { requestedUnits: plan.units });
  const windowed = g.ownerHasRange
    ? applyWindowsToSlots(await loadBookingWindows(owner.id, resource.id), resource.id, dateStr, raw, true)
    : { slots: raw, windows: null, outside: 0 };
  const rules = await loadActivePriceRules(owner.id);
  return {
    maxPersons,
    windowHint: windowed.windows,
    outsideWindow: windowed.outside,
    windowOverride: false,
    slots: windowed.slots.map((s) => {
      const q = applyPriceFactor(quoteWithRules(option, { resourceId: resource.id, startsAt: s.startsAt, persons: plan.persons, booker }, settings, rules), g.priceFactorPercent, t);
      return { time: s.time, available: s.available, reason: s.reason, remaining: s.remaining, ...q };
    }),
  };
}
