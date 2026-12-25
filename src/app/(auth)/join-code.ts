import "server-only";
import { db } from "@/lib/db";
import { clientIp, refundThrottle, throttle, THROTTLE } from "@/lib/auth";
import { tenantLogoUrl } from "@/components/avatar";

/** Normalisiert einen Beitrittscode aus der URL (nur Buchstaben/Ziffern, max. 12). */
export function normalizeJoinCode(raw: string | string[] | undefined) {
  const v = (Array.isArray(raw) ? raw[0] : raw)?.trim().toUpperCase() ?? "";
  return /^[A-Z0-9]{4,12}$/.test(v) ? v : null;
}

/**
 * Name und Logo des Vereins zu einem Beitrittscode (nur zur Anzeige, keine weiteren Daten).
 * Falsche Codes sind pro IP gedrosselt, damit die Vorschau nicht zum Durchprobieren von Codes taugt;
 * bei Überschreitung entfällt nur die Vorschau, der Beitritt selbst ist separat gedrosselt.
 */
export async function lookupJoinTenant(code: string | null) {
  if (!code) return null;
  const key = `join-preview-ip:${await clientIp()}`;
  const limited = throttle(key, THROTTLE.joinCode.limit * 3, THROTTLE.joinCode.windowMs);
  if (limited) return null;
  const t = await db.tenant.findFirst({ where: { joinCode: code, deletedAt: null }, select: { id: true, name: true, city: true, logoPath: true, updatedAt: true } });
  if (!t) return null;
  refundThrottle(key);
  return { name: t.name, city: t.city, logoUrl: tenantLogoUrl(t) };
}
