import "server-only";
import { db } from "@/lib/db";
import { cleanupExpiredSessions } from "@/lib/auth";
import { cleanupPasskeyChallenges } from "@/modules/core/passkeys";
import { purgeOldErrors } from "@/lib/errors/record";
import { purgeExpiredTrash } from "@/modules/scores/trash";
import { anonymizeOldGuests } from "@/modules/events/public-service";
import { anonymizeOldBookingGuests } from "@/modules/bookings/public-service";

const DAY = 86_400_000;

/**
 * Stündliches Aufräumen:
 * - abgelaufene Sessions und nicht eingelöste Passkey-Aufgaben
 * - abgelaufene oder benutzte AuthTokens älter als 7 Tage (Wiederherstellungscodes laufen nie ab
 *   und werden nur nach Benutzung entfernt)
 * - abgelaufene Einladungen älter als 30 Tage
 * - versandte/übersprungene Mails älter als 90 Tage
 * - Papierkorb: gelöschte Durchgänge nach 30 Tagen
 * - Kontaktangaben von Anmeldungen ohne Konto 90 Tage nach dem Anlass
 * - Fehlerprotokoll: Fehler ohne Wiederholung seit 90 Tagen
 */
export async function runCleanup(): Promise<Record<string, number>> {
  const now = Date.now();
  const weekAgo = new Date(now - 7 * DAY);
  const sessions = await cleanupExpiredSessions();
  const passkeyChallenges = await cleanupPasskeyChallenges();
  const tokens = await db.authToken.deleteMany({
    where: {
      OR: [
        { expiresAt: { lt: weekAgo } },
        { usedAt: { not: null, lt: weekAgo } },
      ],
    },
  });
  const invitations = await db.invitation.deleteMany({
    where: { acceptedAt: null, expiresAt: { lt: new Date(now - 30 * DAY) } },
  });
  const mails = await db.mailMessage.deleteMany({
    where: { status: { in: ["SENT", "SKIPPED"] }, createdAt: { lt: new Date(now - 90 * DAY) } },
  });
  const eventGuests = await anonymizeOldGuests();
  const bookingGuests = await anonymizeOldBookingGuests();
  const trash = await purgeExpiredTrash();
  const errors = await purgeOldErrors();
  return { sessions, passkeyChallenges, tokens: tokens.count, invitations: invitations.count, mails: mails.count, eventGuests, bookingGuests, trash, errors };
}
