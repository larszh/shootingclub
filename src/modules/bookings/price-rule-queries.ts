import "server-only";
import { db } from "@/lib/db";
import { hasTenantAccess } from "@/lib/membership-access";
import type { DbClient } from "./queries";
import type { Booker, PriceRule } from "./price-rules";

const select = { id: true, name: true, resourceId: true, audience: true, weekdays: true, startTime: true, endTime: true, kind: true, value: true, isActive: true, sortOrder: true } as const;
const orderBy = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }, { id: "asc" as const }];

/** Aktive Preisregeln des Vereins, dem die Ressource gehört, in der Reihenfolge ihrer Prüfung. */
export async function loadActivePriceRules(tenantId: string, client: DbClient = db): Promise<PriceRule[]> {
  return client.bookingPriceRule.findMany({ where: { tenantId, isActive: true }, select, orderBy });
}

/** Alle Preisregeln für die Verwaltung (auch ausgeschaltete). */
export async function listPriceRules(tenantId: string, client: DbClient = db): Promise<PriceRule[]> {
  return client.bookingPriceRule.findMany({ where: { tenantId }, select, orderBy });
}

export async function getPriceRule(tenantId: string, id: string): Promise<PriceRule | null> {
  if (!id || id.length > 40) return null;
  return db.bookingPriceRule.findFirst({ where: { id, tenantId }, select });
}

/** Buchende Person als eigenes Mitglied mit aktuellem Status (ohne Zugang: nur Regeln für «Alle»). */
export async function memberBooker(tenantId: string, userId: string | null, client: DbClient = db): Promise<Booker> {
  const m = userId ? await client.membership.findUnique({ where: { userId_tenantId: { userId, tenantId } }, select: { status: true } }) : null;
  return { kind: "MEMBER", status: m && hasTenantAccess(m.status) ? m.status : null };
}
