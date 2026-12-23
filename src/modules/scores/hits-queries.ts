import "server-only";
import { db } from "@/lib/db";
import { safeJson } from "@/lib/utils";
import { parseHits, supportsHits, type Hit } from "./hits";
import { localizedStageName } from "./preset-i18n";
import { parseStages } from "./types";
import type { HitPattern } from "./ui/hit-pattern";

/** So viele Durchgänge mit Trefferlage fliessen in das persönliche Trefferbild ein. */
const PATTERN_MATCHES = 10;

/**
 * Persönliches Trefferbild eines Programms: je Serie die Lagen aus den letzten Durchgängen des
 * Benutzers im Verein. Ohne Lagen oder ohne Ringwertung leer.
 */
export async function getMyHitPatterns(tenantId: string, userId: string, programId: string, locale?: string): Promise<{ matches: number; patterns: HitPattern[] }> {
  const empty = { matches: 0, patterns: [] };
  const program = await db.program.findUnique({ where: { id: programId }, select: { tenantId: true, scoringMode: true, stagesJson: true } });
  if (!program || (program.tenantId && program.tenantId !== tenantId) || !supportsHits(program.scoringMode)) return empty;
  const parts = await db.matchParticipant.findMany({
    where: { userId, match: { tenantId, programId }, results: { some: { hitsJson: { not: null } } } },
    select: { results: { where: { hitsJson: { not: null } }, select: { stageIndex: true, shotsJson: true, hitsJson: true } } },
    orderBy: [{ match: { date: "desc" } }, { match: { createdAt: "desc" } }],
    take: PATTERN_MATCHES,
  });
  if (!parts.length) return empty;
  const patterns = parseStages(program.stagesJson).flatMap((st, i): HitPattern[] => {
    const hits: Array<Hit | null> = [];
    for (const p of parts) {
      const r = p.results.find((x) => x.stageIndex === i);
      if (!r) continue;
      const shots = safeJson<unknown[]>(r.shotsJson, []);
      hits.push(...(parseHits(r.hitsJson, Array.isArray(shots) ? shots.length : 0) ?? []));
    }
    if (!hits.some((h) => h !== null)) return [];
    return [{ key: String(i), title: program.tenantId ? st.name : localizedStageName(st.name, locale), hits, maxPerShot: st.maxPerShot, shotCount: hits.length }];
  });
  return { matches: parts.length, patterns };
}
