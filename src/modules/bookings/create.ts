import "server-only";
import { db } from "@/lib/db";
import type { Booking, Prisma } from "@/generated/prisma/client";
import { getSlotsForDay, type BookingSettingsView, type DbClient, type ResourceView } from "./queries";

export const SLOT_TAKEN = "Dieser Termin wurde soeben vergeben. Bitte eine andere Zeit wählen.";

/** Buchungsdaten oder eine Meldung, mit der die Buchung abgelehnt wird. */
export type BookingDraft = { data: Prisma.BookingUncheckedCreateInput } | { error: string };

/**
 * Prüft die Verfügbarkeit erneut und legt die Buchung im selben Schritt an. Die Ressourcen-Zeile
 * wird dafür gesperrt, damit parallele Anfragen die Kapazität nicht gemeinsam überschreiten.
 * `draft` läuft in derselben Transaktion und berechnet dort den Preis (Preisregeln, Status des Mitglieds).
 * Liefert `error: null`, wenn der Termin inzwischen belegt ist.
 * `tenantId` ist der Verein, dem die Ressource gehört (bei gemeinsamen Anlagen der Eigentümer).
 */
export async function createBookingIfFree(
  slotQuery: { tenantId: string; resource: ResourceView; settings: BookingSettingsView; date: string; time: string; durationMinutes: number; requestedUnits: number; bypassLimits?: boolean },
  draft: (client: DbClient) => Promise<BookingDraft>,
): Promise<{ ok: true; booking: Booking } | { ok: false; error: string | null }> {
  const { tenantId, resource, settings, date, time, durationMinutes, requestedUnits, bypassLimits } = slotQuery;
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`Resource\` WHERE id = ${resource.id} FOR UPDATE`;
    const slots = await getSlotsForDay(tenantId, resource, settings, date, durationMinutes, { bypassLimits, client: tx, requestedUnits });
    if (!slots.find((s) => s.time === time)?.available) return { ok: false, error: null };
    const d = await draft(tx);
    if ("error" in d) return { ok: false, error: d.error };
    return { ok: true, booking: await tx.booking.create({ data: d.data }) };
  });
}
