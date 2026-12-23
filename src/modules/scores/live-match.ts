import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import type { ActiveTenant, AppContext } from "@/lib/tenant";
import { getMatch } from "./queries";
import { livePageKey, type LiveMatchResponse } from "./live-merge";

/**
 * Stand eines Durchgangs für die laufende Aktualisierung (/api/sync/match/[id]). Zugriff wie auf die
 * Durchgangsseite (Teilnehmer, Ersteller, Trainer); null = nicht gefunden oder kein Zugriff.
 * Ohne Änderung seit `since` werden keine Schüsse gelesen.
 */
export async function liveMatchState(ctx: AppContext & { tenant: ActiveTenant }, matchId: string, since: string | null): Promise<LiveMatchResponse | null> {
  const m = await db.match.findFirst({
    where: { id: matchId, tenantId: ctx.tenant.id },
    select: {
      status: true,
      createdById: true,
      participants: {
        select: {
          id: true, userId: true, isOfficial: true, attempt: true, passed: true, weaponCategory: true,
          results: { select: { id: true, updatedAt: true, clientUpdatedAt: true, total: true }, orderBy: { stageIndex: "asc" } },
        },
        orderBy: { sortOrder: "asc" },
      },
    },
  });
  if (!m) return null;
  const allowed = m.createdById === ctx.user.id || m.participants.some((p) => p.userId === ctx.user.id) || ctx.can("match.viewAll");
  if (!allowed) return null;

  const pageKey = livePageKey(m);
  const rows = m.participants.flatMap((p) => p.results.map((r) => `${r.id}:${r.updatedAt.getTime()}:${r.clientUpdatedAt?.getTime() ?? 0}:${r.total}`));
  const version = createHash("sha256").update([pageKey, ...rows].join("|")).digest("hex").slice(0, 24);
  if (since === version) return { changed: false, version };

  // Version vor den Schüssen gelesen: kommt dazwischen etwas dazu, ändert sich die Version beim nächsten Abruf erneut
  const generatedAt = new Date().toISOString();
  const view = await getMatch(ctx, matchId);
  if (!view) return null;
  return {
    changed: true,
    version,
    pageKey: livePageKey(view),
    generatedAt,
    status: view.status,
    participants: view.participants.map((p) => ({ id: p.id, results: p.results.filter((r) => r.shots.length > 0 || r.total !== 0) })),
  };
}
