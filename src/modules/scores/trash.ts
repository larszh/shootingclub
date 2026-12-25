import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import type { ActiveTenant, AppContext } from "@/lib/tenant";

type TenantCtx = AppContext & { tenant: ActiveTenant };

/**
 * Papierkorb für Durchgänge: Beim Löschen wird der ganze Durchgang als Kopie in TrashItem abgelegt und
 * aus den Tabellen entfernt. So muss keine Auswertung (Rangliste, Statistik, Meisterschaft …) gelöschte
 * Durchgänge ausfiltern. Zurückgeholt wird mit den alten IDs, Links darauf gelten also wieder.
 */
export const TRASH_DAYS = 30;
const DAY = 86_400_000;

const date = z.coerce.date();
const snapshotSchema = z.object({
  v: z.literal(1),
  programName: z.string(),
  match: z.object({
    id: z.string(), tenantId: z.string(), programId: z.string(), createdById: z.string().nullable(), title: z.string().nullable(), date,
    locationNote: z.string().nullable(), status: z.string(), clientId: z.string().nullable(), eventId: z.string().nullable(), finishedAt: date.nullable(), createdAt: date,
  }),
  participants: z.array(z.object({
    id: z.string(), userId: z.string().nullable(), guestName: z.string().nullable(), note: z.string().nullable(), sortOrder: z.number(), total: z.number().nullable(), zeros: z.number().nullable(),
    attempt: z.number().nullable(), passed: z.boolean().nullable(), weaponCategory: z.string().nullable(),
    results: z.array(z.object({ stageIndex: z.number(), hitsJson: z.string().nullable(), shotsJson: z.string(), total: z.number(), clientUpdatedAt: date.nullable() })),
    qualificationIds: z.array(z.string()),
  })),
});
type Snapshot = z.infer<typeof snapshotSchema>;

type Actor = { id: string; name: string };

/** Durchgang in den Papierkorb legen. false = gibt es nicht (mehr) oder enthält amtliche Resultate. */
export async function trashMatch(tenantId: string, matchId: string, actor: Actor, now: Date = new Date()): Promise<boolean> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`Match\` WHERE id = ${matchId} FOR UPDATE`;
    const m = await tx.match.findUnique({
      where: { id: matchId },
      include: { program: { select: { name: true } }, participants: { orderBy: { sortOrder: "asc" }, include: { results: { orderBy: { stageIndex: "asc" } }, qualifications: { select: { id: true } } } } },
    });
    if (!m || m.tenantId !== tenantId || m.participants.some((p) => p.isOfficial)) return false;
    // Über das Schema geschrieben: Es entfernt alle Felder, die nicht in die Kopie gehören.
    const snapshot: Snapshot = snapshotSchema.parse({
      v: 1, programName: m.program.name, match: m,
      participants: m.participants.map((p) => ({ ...p, qualificationIds: p.qualifications.map((q) => q.id) })),
    });
    const data = {
      tenantId, label: (m.title ?? m.program.name).slice(0, 191), payloadJson: JSON.stringify(snapshot), ownerId: m.createdById,
      deletedById: actor.id, deletedByName: actor.name.slice(0, 191), deletedAt: now, expiresAt: new Date(now.getTime() + TRASH_DAYS * DAY),
    };
    await tx.trashItem.upsert({ where: { kind_entityId: { kind: "MATCH", entityId: m.id } }, create: { kind: "MATCH", entityId: m.id, ...data }, update: data });
    await tx.match.delete({ where: { id: m.id } });
    return true;
  }, { timeout: 20_000 });
}

/** Eigene (erfasst oder selbst gelöscht) sehen alle, die übrigen nur, wer fremde Durchgänge löschen darf. */
function visibleWhere(ctx: TenantCtx) {
  return {
    tenantId: ctx.tenant.id, kind: "MATCH", expiresAt: { gt: new Date() },
    ...(ctx.can("match.delete") ? {} : { OR: [{ ownerId: ctx.user.id }, { deletedById: ctx.user.id }] }),
  };
}

export async function countTrash(ctx: TenantCtx) {
  return db.trashItem.count({ where: visibleWhere(ctx) });
}

export async function listTrash(ctx: TenantCtx) {
  const rows = await db.trashItem.findMany({ where: visibleWhere(ctx), orderBy: { deletedAt: "desc" }, take: 100 });
  return rows.flatMap((r) => {
    const s = parse(r.payloadJson);
    return s ? [{
      id: r.id, title: s.match.title ?? s.programName, programName: s.programName, date: s.match.date, shooters: s.participants.length,
      deletedAt: r.deletedAt, deletedByName: r.deletedByName, daysLeft: Math.max(1, Math.ceil((r.expiresAt.getTime() - Date.now()) / DAY)),
    }] : [];
  });
}

function parse(json: string): Snapshot | null {
  try {
    return snapshotSchema.parse(JSON.parse(json));
  } catch {
    return null;
  }
}

export type RestoreResult = { ok: true; matchId: string } | { ok: false; code: "gone" | "program" | "exists" };

/** Durchgang samt Resultaten zurückholen. Inzwischen gelöschte Personen und Anlässe bleiben leer. */
export async function restoreMatch(ctx: TenantCtx, trashId: string): Promise<RestoreResult> {
  return db.$transaction(async (tx): Promise<RestoreResult> => {
    await tx.$queryRaw`SELECT id FROM \`TrashItem\` WHERE id = ${trashId} FOR UPDATE`;
    const row = await tx.trashItem.findFirst({ where: { id: trashId, ...visibleWhere(ctx) } });
    const s = row ? parse(row.payloadJson) : null;
    if (!row || !s || s.match.tenantId !== ctx.tenant.id) return { ok: false, code: "gone" };
    const { match, participants } = s;
    const taken = await tx.match.count({ where: { OR: [{ id: match.id }, ...(match.clientId ? [{ clientId: match.clientId }] : [])] } });
    if (taken) return { ok: false, code: "exists" };
    const wanted = [...new Set([match.createdById, ...participants.map((p) => p.userId)].filter((v): v is string => !!v))];
    const [program, event, users] = await Promise.all([
      tx.program.findFirst({ where: { id: match.programId, OR: [{ tenantId: null }, { tenantId: ctx.tenant.id }] }, select: { id: true } }),
      match.eventId ? tx.event.findFirst({ where: { id: match.eventId, tenantId: ctx.tenant.id }, select: { id: true } }) : null,
      wanted.length ? tx.user.findMany({ where: { id: { in: wanted } }, select: { id: true, deletedAt: true } }) : [],
    ]);
    if (!program) return { ok: false, code: "program" };
    const known = new Set(users.map((u) => u.id));
    // Zugeordnete Gäste: der Gastname ist der Name der Person und verschwindet mit deren Konto
    const anonymous = new Set(users.filter((u) => u.deletedAt).map((u) => u.id));
    const user = (id: string | null) => (id && known.has(id) ? id : null);
    await tx.match.create({ data: { ...match, createdById: user(match.createdById), eventId: event?.id ?? null } });
    await tx.matchParticipant.createMany({
      data: participants.map((p) => ({
        id: p.id, matchId: match.id, userId: user(p.userId), guestName: p.userId && anonymous.has(p.userId) ? null : p.guestName, note: p.note, sortOrder: p.sortOrder, total: p.total, zeros: p.zeros,
        attempt: p.attempt, passed: p.passed, weaponCategory: p.weaponCategory,
      })),
    });
    await tx.matchResult.createMany({ data: participants.flatMap((p) => p.results.map((r) => ({ ...r, participantId: p.id }))) });
    for (const p of participants) {
      if (p.qualificationIds.length) await tx.qualification.updateMany({ where: { id: { in: p.qualificationIds }, tenantId: ctx.tenant.id, sourceParticipantId: null }, data: { sourceParticipantId: p.id } });
    }
    await tx.trashItem.delete({ where: { id: row.id } });
    return { ok: true, matchId: match.id };
  }, { timeout: 20_000 });
}

/** Endgültig löschen. */
export async function purgeTrash(ctx: TenantCtx, trashId: string): Promise<boolean> {
  const res = await db.trashItem.deleteMany({ where: { id: trashId, ...visibleWhere(ctx) } });
  return res.count > 0;
}

/** Aufräumjob: abgelaufene Einträge entfernen. */
export async function purgeExpiredTrash(now: Date = new Date()): Promise<number> {
  return (await db.trashItem.deleteMany({ where: { expiresAt: { lte: now } } })).count;
}
