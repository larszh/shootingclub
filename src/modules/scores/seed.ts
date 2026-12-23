/**
 * Demo: ein Durchgang mit Trefferbild (prisma/seed.ts). Bewusst nur relative Imports und kein
 * "server-only". Idempotent über die feste clientId.
 */
import type { PrismaClient } from "../../generated/prisma/client";
import { normalizeHit, ringValue } from "./hits";

type Db = Pick<PrismaClient, "program" | "match">;

/** Leicht nach rechts oben verschobene Gruppe. */
const HITS = [[0.05, 0.12], [0.14, 0.2], [0.02, 0.04], [0.22, 0.1], [0.1, 0.26], [0.31, 0.18], [-0.06, 0.09], [0.16, 0.02], [0.12, 0.15], [0.42, 0.33]].map(([x, y]) => normalizeHit(x!, y!));

export async function seedDemoHitPattern(db: Db, tenantId: string, userId: string) {
  const clientId = `demo-hits-${tenantId}`.slice(0, 64);
  if (await db.match.findUnique({ where: { clientId }, select: { id: true } })) return false;
  const program = await db.program.findFirst({ where: { tenantId: null, name: "Freies Training – 10 Schuss" }, select: { id: true } });
  if (!program) return false;
  const shots = HITS.map((h) => ringValue(h, 10, false));
  const total = shots.reduce((a, b) => a + b, 0);
  const at = new Date(Date.now() - 2 * 86_400_000);
  await db.match.create({
    data: {
      tenantId, programId: program.id, createdById: userId, clientId, title: "Demo: Training mit Trefferbild", date: at, status: "FINISHED", finishedAt: at,
      participants: { create: { userId, total, zeros: 0, results: { create: { stageIndex: 0, shotsJson: JSON.stringify(shots), hitsJson: JSON.stringify(HITS), total } } } },
    },
  });
  return true;
}
