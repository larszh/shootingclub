import "server-only";
import { registerJob } from "./index";
import { sendDueMails } from "@/lib/mail/sender";
import { runCleanup } from "./cleanup";
import { purgeDeletedTenants } from "@/modules/core/tenant-purge";
import { backfillMatchTotals } from "@/modules/scores/sync";
import { runShiftReminders } from "@/modules/shifts/service";
import { runWeaponReminders } from "@/modules/weapons/service";
import { runFederalReminders } from "@/modules/federal/service";
import { bookingReminders } from "@/modules/bookings/reminders";
import { expireAllUnpaidBookings } from "@/modules/bookings/queries";
import { purgeExpiredAiCache } from "@/lib/ai/cache";
import { runEventGuestReminders } from "@/modules/events/public-service";
import { runWaitlistPromotions } from "@/modules/events/waitlist-service";
import { reportNewErrors } from "@/modules/feedback/service";
import { runPollReminders } from "@/modules/polls/service";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/**
 * Erinnerungs-Hooks: Funktionen anderer Module, die stündlich laufen und selbst entscheiden,
 * ob etwas fällig ist (z.B. Mails mit dedupeKey). Neue Hooks hier eintragen.
 */
const REMINDER_HOOKS: Array<{ name: string; fn: () => Promise<unknown> }> = [
  // Jeder Hook dedupliziert selbst (Audit-Marker «<modul>.reminder»), stündlicher Aufruf ist sicher.
  { name: "shifts", fn: () => runShiftReminders() }, // 07–22 Uhr: Schicht in 24 h, Unterbesetzung, ablaufende Qualifikationen
  { name: "weapons", fn: () => runWeaponReminders() }, // ab 08 Uhr: überfällige Ausleihen, Meldefristen Minderjährige, Wartung
  { name: "federal", fn: () => runFederalReminders() }, // Fristen 14/3 Tage vorher, Vorabend-Erinnerung Obligatorisch
  { name: "bookings", fn: () => bookingReminders() }, // 07–21 Uhr: Reservation in den nächsten 24 h (Booking.reminderSentAt + dedupeKey)
  { name: "booking-expiry", fn: () => expireAllUnpaidBookings() }, // Online-Zahlung nicht rechtzeitig: Termin frei, Mail an Personen ohne Konto
  { name: "event-guests", fn: () => runEventGuestReminders() }, // 10–20 Uhr am Vortag: Angemeldete ohne Konto (dedupeKey)
  { name: "event-waitlist", fn: () => runWaitlistPromotions() }, // Warteliste: Plätze, die ohne Abmeldung frei wurden (z.B. gelöschtes Konto)
  { name: "polls", fn: () => runPollReminders() }, // Umfrage endet in 24 h: wer noch nicht abgestimmt hat (dedupeKey)
];

/** Alle Plattform-Jobs registrieren. Wird vom Runner einmal pro Prozess aufgerufen. */
export function registerDefaultJobs() {
  registerJob("mail.send", 30_000, async () => {
    await sendDueMails();
  });

  registerJob("cleanup", HOUR, async () => {
    await runCleanup();
  });

  registerJob("tenant.purge", DAY, async () => {
    await purgeDeletedTenants();
  });

  // Gespeicherte Totale (MatchParticipant.total/zeros) für Altdaten nachtragen; idempotent,
  // höchstens 10 × 200 Durchgänge pro Lauf.
  registerJob("scores.backfill", DAY, async () => {
    for (let i = 0; i < 10; i++) {
      if ((await backfillMatchTotals()) === 0) break;
    }
  });

  // Abgelaufene KI-Zwischenspeicher (Coach-Auswertungen, Berichtsentwürfe) entfernen.
  registerJob("ai.cache.purge", DAY, async () => {
    await purgeExpiredAiCache();
  });

  // Neue Fehler im Betrieb: höchstens eine Nachricht pro Tag an den Betreiber.
  registerJob("errors.report", DAY, async () => {
    await reportNewErrors();
  });

  registerJob("reminders", HOUR, async () => {
    const errors: string[] = [];
    for (const hook of REMINDER_HOOKS) {
      try {
        await hook.fn();
      } catch (err) {
        errors.push(`${hook.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (errors.length) throw new Error(errors.join("; "));
  });
}
