import "server-only";
import { db } from "@/lib/db";
import { accessStatusWhere } from "@/lib/membership-access";
import { localizedProgramName } from "./preset-i18n";

/** So viele Resultate zeigt die Seite höchstens (Zuordnen «alle mit diesem Namen» gilt trotzdem für alle). */
export const GUEST_LIST_LIMIT = 1000;
export const ASSIGNED_LIST_LIMIT = 200;

const select = {
  id: true, matchId: true, userId: true, guestName: true, isOfficial: true, total: true,
  user: { select: { name: true } },
  match: { select: { date: true, title: true, program: { select: { name: true, tenantId: true, scoringMode: true } } } },
} as const;

const newestFirst = [{ match: { date: "desc" as const } }, { match: { createdAt: "desc" as const } }, { id: "desc" as const }];

export type GuestResultRow = {
  id: string;
  matchId: string;
  userId: string | null;
  guestName: string;
  memberName: string | null;
  isOfficial: boolean;
  total: number | null;
  decimal: boolean;
  date: Date;
  program: string;
  title: string | null;
};

type Raw = {
  id: string; matchId: string; userId: string | null; guestName: string | null; isOfficial: boolean; total: number | null;
  user: { name: string } | null;
  match: { date: Date; title: string | null; program: { name: string; tenantId: string | null; scoringMode: string } };
};

function toRow(p: Raw, locale: string): GuestResultRow {
  const { program } = p.match;
  return {
    id: p.id, matchId: p.matchId, userId: p.userId, guestName: p.guestName ?? "Gast", memberName: p.user?.name ?? null,
    isOfficial: p.isOfficial, total: p.total, decimal: program.scoringMode === "RINGS_DECIMAL", date: p.match.date,
    program: program.tenantId ? program.name : localizedProgramName(program.name, locale), title: p.match.title,
  };
}

/** Resultate von Gästen im Verein, neueste zuerst. Mit `ids` bzw. `take` begrenzt. */
export async function listGuestResults(tenantId: string, locale: string, opts: { ids?: string[]; take?: number } = {}): Promise<GuestResultRow[]> {
  const rows = await db.matchParticipant.findMany({
    where: { userId: null, match: { tenantId }, ...(opts.ids ? { id: { in: opts.ids } } : {}) },
    select, orderBy: newestFirst, take: opts.take,
  });
  return rows.map((r) => toRow(r, locale));
}

/** Zugeordnete Gäste (Mitglied mit erhaltenem Gastnamen), neueste Durchgänge zuerst. */
export async function listAssignedGuests(tenantId: string, locale: string, opts: { ids?: string[]; take?: number } = {}): Promise<GuestResultRow[]> {
  const rows = await db.matchParticipant.findMany({
    where: { userId: { not: null }, guestName: { not: null }, match: { tenantId }, ...(opts.ids ? { id: { in: opts.ids } } : {}) },
    select, orderBy: newestFirst, take: opts.take,
  });
  return rows.map((r) => toRow(r, locale));
}

/** Aktuelles Mitglied des Vereins (nicht ausgetreten, Konto nicht gelöscht), sonst null. */
export async function findAssignableMember(tenantId: string, userId: string): Promise<{ id: string; name: string } | null> {
  const m = await db.membership.findFirst({
    where: { tenantId, userId, status: accessStatusWhere(), user: { deletedAt: null } },
    select: { user: { select: { id: true, name: true } } },
  });
  return m?.user ?? null;
}
