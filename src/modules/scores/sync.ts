import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { accessStatusWhere } from "@/lib/membership-access";
import { audit } from "@/lib/audit";
import { MODULES } from "@/lib/modules";
import { can, type Permission } from "@/lib/permissions";
import type { CurrentUser } from "@/lib/auth";
import type { ScoreMatch, SyncMapping, SyncOpResult } from "@/lib/offline/types";
import { MAX_STAGE_PENALTIES, parseStages, sanitizeShots, stageEntryLimit, stageTotal, type ScoringMode } from "./types";
import type { MatchView } from "./queries";
import { participantTotals, totalsChanged } from "./totals";
import { decideSave, STAGE_CONFLICT_MSG, type StoredStage } from "./save-decision";
import { clampClientTime, incomingWins } from "./sync-time";
import { evaluatePass, type PassRule } from "./official";
import { carryHits, fitHits, hitsToJson, isHit, parseHits, supportsHits, type Hits } from "./hits";

/**
 * Server-Logik für Durchgänge, gemeinsam genutzt von den Server Actions und der
 * Offline-Synchronisierung (/api/sync). Alle Funktionen prüfen Tenant und Rechte.
 */

export type ScoreActor = { userId: string; tenantId: string; can: (perm: Permission) => boolean };

type CoreFail = { ok: false; error: string; code: string; retry: boolean; /** Nur bei Konflikt: gespeicherter Stand der Serie */ current?: StoredStage };
const coreFail = (error: string, code: string, retry = false): CoreFail => ({ ok: false, error, code, retry });

// ---------------------------------------------------------------------------
// Validierung
// ---------------------------------------------------------------------------

const idString = z.string().trim().min(1).max(64);
const clientIdSchema = z.string().trim().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/, "Ungültige Client-ID");

export const matchParticipantInputSchema = z.object({
  userId: idString.optional(),
  guestName: z.string().trim().max(60).optional(),
  note: z.string().trim().max(120).optional(),
});

export const createMatchInputSchema = z.object({
  clientId: clientIdSchema.optional(),
  programId: z.string().trim().min(1, "Programm wählen").max(64),
  title: z.string().trim().max(80).optional(),
  date: z.string().trim().max(40).optional(),
  locationNote: z.string().trim().max(120).optional(),
  participants: z.array(matchParticipantInputSchema).min(1, "Mindestens ein Teilnehmer").max(20),
});
export type CreateMatchInput = z.infer<typeof createMatchInputSchema>;

const matchRefSchema = z
  .object({ matchId: idString.optional(), matchClientId: clientIdSchema.optional() })
  .refine((r) => !!r.matchId || !!r.matchClientId, "Durchgang fehlt");

const timestampSchema = z.union([z.number(), z.string(), z.date()]).optional();

const MAX_ENTRIES = 200 + MAX_STAGE_PENALTIES;
const MAX_SENT = 50;

/** Trefferlagen parallel zu den Schüssen: gleiche Länge, je [x, y] im erlaubten Bereich oder null. Fehlt = keine Angabe. */
const hitsSchema = z.array(z.unknown().refine((h) => h === null || isHit(h), "Ungültige Eingabe")).max(MAX_ENTRIES);

export const saveStageResultInputSchema = z.intersection(
  matchRefSchema,
  z
    .object({
      participantKey: z.union([z.string().trim().min(1).max(64), z.number().int().min(0).max(100)]).transform(String),
      stageIndex: z.number().int().min(0).max(100),
      shots: z.array(z.number()).max(MAX_ENTRIES),
      hits: hitsSchema.nullish(),
      /** Serverstand, auf dem die Eingabe aufbaut (fehlt bei älteren Apps: dann entscheidet der Zeitstempel) */
      base: z.array(z.number()).max(MAX_ENTRIES).optional(),
      /** Eigene, abgeschickte Zwischenstände ohne Bestätigung (verlorene Antwort), siehe save-decision.ts */
      sent: z.array(z.array(z.number()).max(MAX_ENTRIES)).max(MAX_SENT).optional(),
      clientUpdatedAt: timestampSchema,
    })
    .refine((v) => !v.hits || v.hits.length === v.shots.length, "Ungültige Eingabe"),
);
export type SaveStageResultInput = z.input<typeof saveStageResultInputSchema>;

export const setMatchStatusInputSchema = z.intersection(
  matchRefSchema,
  z.object({ status: z.enum(["OPEN", "FINISHED"]), clientUpdatedAt: timestampSchema }),
);

function parseMatchDate(date: string | undefined): Date {
  if (!date) return new Date();
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function isUniqueViolation(e: unknown) {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}

// ---------------------------------------------------------------------------
// Tenant-Kontext für die Synchronisierung (pro Operation, unabhängig vom aktiven Tenant)
// ---------------------------------------------------------------------------

/** Liefert den Akteur für einen Tenant, wenn der Benutzer Zugriff hat und das Modul aktiv ist. */
export async function scoreActorForTenant(user: CurrentUser, tenantId: string): Promise<ScoreActor | CoreFail> {
  const membership = user.memberships.find((m) => m.tenantId === tenantId);
  if (!membership) {
    if (!user.isSuperAdmin) return coreFail("Kein Zugriff auf diesen Verein", "forbidden");
    const exists = await db.tenant.findUnique({ where: { id: tenantId }, select: { id: true } });
    if (!exists) return coreFail("Verein nicht gefunden", "not_found");
  }
  const setting = await db.tenantModule.findFirst({ where: { tenantId, moduleKey: "scores" } });
  const enabled = setting ? setting.enabled : (MODULES.find((m) => m.key === "scores")?.defaultEnabled ?? false);
  if (!enabled) return coreFail("Punkteerfassung ist in diesem Verein nicht aktiv", "module_disabled");
  const actor = { isSuperAdmin: user.isSuperAdmin, role: membership?.role ?? null };
  return { userId: user.id, tenantId, can: (perm) => can(actor, perm) };
}

// ---------------------------------------------------------------------------
// Durchgang erstellen (idempotent über clientId)
// ---------------------------------------------------------------------------

function mappingFor(clientId: string, matchId: string, count: number, participants: Array<{ id: string; sortOrder: number }>): SyncMapping {
  const participantIds = Array.from({ length: count }, (_, i) => participants.find((p) => p.sortOrder === i)?.id ?? null);
  return { matchClientId: clientId, matchId, participantIds };
}

export async function createMatchCore(
  actor: ScoreActor,
  input: CreateMatchInput,
): Promise<{ ok: true; matchId: string; created: boolean; mapping: SyncMapping | null } | CoreFail> {
  if (!actor.can("match.create")) return coreFail("Keine Berechtigung", "forbidden");
  const { clientId, programId, title, date, locationNote, participants } = input;

  const existingByClientId = async () => {
    if (!clientId) return null;
    const existing = await db.match.findUnique({ where: { clientId }, include: { participants: { select: { id: true, sortOrder: true } } } });
    if (!existing) return null;
    if (existing.tenantId !== actor.tenantId || existing.createdById !== actor.userId) return coreFail("Konflikt mit einem anderen Durchgang", "conflict");
    return { ok: true as const, matchId: existing.id, created: false, mapping: mappingFor(clientId, existing.id, participants.length, existing.participants) };
  };

  const already = await existingByClientId();
  if (already) return already;

  const program = await db.program.findUnique({ where: { id: programId } });
  if (!program || (program.tenantId && program.tenantId !== actor.tenantId) || program.isArchived) return coreFail("Programm nicht verfügbar", "program_unavailable");

  // Nur aktuelle Mitglieder desselben Tenants (nicht ausgetreten, Konto nicht gelöscht) als Gegner;
  // Reihenfolge = Index aus dem Client.
  const memberIds = new Set((await db.membership.findMany({ where: { tenantId: actor.tenantId, status: accessStatusWhere(), user: { deletedAt: null } }, select: { userId: true } })).map((m) => m.userId));
  const seen = new Set<string>();
  const rows: Array<{ userId: string | null; guestName: string | null; note: string | null; sortOrder: number }> = [];
  participants.forEach((p, index) => {
    if (p.userId) {
      if (!memberIds.has(p.userId) || seen.has(p.userId)) return;
      seen.add(p.userId);
      rows.push({ userId: p.userId, guestName: null, note: p.note || null, sortOrder: index });
    } else {
      rows.push({ userId: null, guestName: p.guestName || "Gast", note: p.note || null, sortOrder: index });
    }
  });
  if (rows.length === 0) return coreFail("Mindestens ein Teilnehmer", "invalid");

  try {
    const match = await db.match.create({
      data: {
        tenantId: actor.tenantId,
        programId,
        createdById: actor.userId,
        clientId: clientId ?? null,
        title: title || null,
        date: parseMatchDate(date),
        locationNote: locationNote || null,
        participants: { create: rows },
      },
      include: { participants: { select: { id: true, sortOrder: true } } },
    });
    revalidatePath("/scores");
    return { ok: true, matchId: match.id, created: true, mapping: clientId ? mappingFor(clientId, match.id, participants.length, match.participants) : null };
  } catch (e) {
    // Gleichzeitige Übertragung derselben clientId: vorhandenen Durchgang zurückgeben
    if (isUniqueViolation(e)) {
      const again = await existingByClientId();
      if (again) return again;
    }
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Bestehenden Durchgang laden und Rechte prüfen
// ---------------------------------------------------------------------------

async function loadMatchForActor(actor: ScoreActor, ref: { matchId?: string; matchClientId?: string }) {
  const include = { program: true, participants: true } as const;
  const m = ref.matchId
    ? await db.match.findUnique({ where: { id: ref.matchId }, include })
    : await db.match.findUnique({ where: { clientId: ref.matchClientId! }, include });
  if (!m) {
    // Offline erstellter Durchgang ist (noch) nicht übertragen: später erneut versuchen
    return ref.matchId ? coreFail("Durchgang nicht gefunden", "not_found") : coreFail("Durchgang wird noch übertragen", "pending_dependency", true);
  }
  if (m.tenantId !== actor.tenantId) return coreFail("Durchgang nicht gefunden", "not_found");
  const isCreator = m.createdById === actor.userId;
  const isParticipant = m.participants.some((p) => p.userId === actor.userId);
  if (!isCreator && !isParticipant && !actor.can("match.viewAll")) return coreFail("Keine Berechtigung", "forbidden");
  return { ok: true as const, match: m, isCreator };
}

// ---------------------------------------------------------------------------
// Gespeicherte Kennzahlen (MatchParticipant.total/zeros, Match.finishedAt)
// ---------------------------------------------------------------------------

/**
 * Berechnet Total und Nuller der Teilnehmer eines Durchgangs aus den gespeicherten Serien neu
 * (eine Abfrage für alle Teilnehmer, geschrieben wird nur bei Änderungen). Mit participantId
 * nur für diesen Teilnehmer. Wird nach jedem Speichern einer Serie und beim Abschliessen aufgerufen.
 *
 * Geschrieben wird nur unter Zeilensperre (SELECT … FOR UPDATE auf den Teilnehmer) mit frisch
 * gelesenen Serien: zwei gleichzeitige Speicherungen verschiedener Serien können sonst ein
 * veraltetes Total ablegen (Lost Update). Die Sperre serialisiert die Neuberechnungen; die
 * zuletzt laufende liest alle zuvor gespeicherten Serien.
 */
export async function recomputeMatchTotals(matchId: string, participantId?: string): Promise<number> {
  const parts = await db.matchParticipant.findMany({
    where: { matchId, ...(participantId ? { id: participantId } : {}) },
    select: { id: true, total: true, zeros: true, results: { select: { shotsJson: true, total: true } } },
  });
  let updated = 0;
  for (const p of parts) {
    // Unveränderte Teilnehmer ohne Sperre überspringen; eine parallele Speicherung berechnet selbst neu.
    if (!totalsChanged(p, participantTotals(p.results))) continue;
    const wrote = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM \`MatchParticipant\` WHERE id = ${p.id} FOR UPDATE`;
      const fresh = await tx.matchParticipant.findUnique({
        where: { id: p.id },
        select: { total: true, zeros: true, results: { select: { shotsJson: true, total: true } } },
      });
      if (!fresh) return false;
      const next = participantTotals(fresh.results);
      if (!totalsChanged(fresh, next)) return false;
      await tx.matchParticipant.update({ where: { id: p.id }, data: next });
      return true;
    });
    if (wrote) updated += 1;
  }
  return updated;
}

/**
 * Einmalige Nachführung für Daten von vor der Einführung der gespeicherten Kennzahlen:
 * Teilnehmer mit Serien, aber ohne Total, und abgeschlossene Durchgänge ohne finishedAt.
 * Begrenzt pro Aufruf; mehrfach aufrufbar, bis 0 zurückkommt. Match.updatedAt bleibt
 * unverändert (dient der Synchronisierung als Zeitpunkt des letzten Statuswechsels).
 */
export async function backfillMatchTotals(scope: { tenantId?: string; programId?: string; userId?: string } = {}, limit = 200): Promise<number> {
  const matchWhere = { ...(scope.tenantId ? { tenantId: scope.tenantId } : {}), ...(scope.programId ? { programId: scope.programId } : {}) };
  const missing = await db.matchParticipant.findMany({
    where: { total: null, results: { some: {} }, ...(scope.userId ? { userId: scope.userId } : {}), match: matchWhere },
    select: { matchId: true },
    distinct: ["matchId"],
    take: limit,
  });
  let n = 0;
  for (const m of missing) n += await recomputeMatchTotals(m.matchId);
  const unfinished = await db.match.findMany({
    where: { ...matchWhere, status: "FINISHED", finishedAt: null },
    select: { id: true, updatedAt: true },
    take: limit,
  });
  for (const m of unfinished) {
    await db.match.update({ where: { id: m.id }, data: { finishedAt: m.updatedAt, updatedAt: m.updatedAt } });
    n += 1;
  }
  return n;
}

/** «Bestanden» eines amtlichen Resultats nach einer Korrektur durch den Schützenmeister neu berechnen. */
export async function refreshOfficialPass(participantId: string, rule: PassRule): Promise<void> {
  const p = await db.matchParticipant.findUnique({ where: { id: participantId }, select: { total: true, zeros: true, isOfficial: true, passed: true } });
  if (!p || !p.isOfficial) return;
  const passed = evaluatePass(p, rule);
  if (passed !== p.passed) await db.matchParticipant.update({ where: { id: participantId }, data: { passed } });
}

// ---------------------------------------------------------------------------
// Serie speichern (Vergleich mit dem Ausgangsstand; ohne Angabe last-write-wins über clientUpdatedAt)
// ---------------------------------------------------------------------------

const OFFICIAL_LOCKED_MSG = "Amtlich bestätigtes Resultat: Änderungen nur durch den Schützenmeister (zuerst «Bestätigung aufheben»).";
const TOTALS_ONLY_MSG = "Diese Serie wurde nur mit Total importiert und kann nicht bearbeitet werden.";

function parseStoredShots(json: string): number[] | undefined {
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.map((x) => (typeof x === "number" ? x : Number.NaN)) : undefined;
  } catch {
    return undefined;
  }
}

export async function saveStageResultCore(
  actor: ScoreActor,
  raw: SaveStageResultInput,
): Promise<{ ok: true; total: number; ignored: boolean; matchId: string; current: StoredStage } | CoreFail> {
  const parsed = saveStageResultInputSchema.safeParse(raw);
  if (!parsed.success) return coreFail(parsed.error.issues[0]?.message ?? "Ungültige Eingabe", "invalid");
  const input = parsed.data;
  const loaded = await loadMatchForActor(actor, input);
  if (!loaded.ok) return loaded;
  const { match } = loaded;
  if (match.status === "FINISHED") return coreFail("Durchgang ist abgeschlossen.", "finished");

  const byIndex = !!input.matchClientId && /^\d+$/.test(input.participantKey);
  const participant = byIndex
    ? match.participants.find((p) => p.sortOrder === Number(input.participantKey))
    : match.participants.find((p) => p.id === input.participantKey);
  if (!participant) return coreFail("Teilnehmer nicht gefunden", "not_found");
  // Amtlich bestätigte Resultate sind für Schützen schreibgeschützt; nur wer Resultate bestätigen darf, kann sie korrigieren.
  if (participant.isOfficial && !actor.can("results.verify")) {
    return coreFail(OFFICIAL_LOCKED_MSG, "official_locked");
  }
  // Amtliche Programme: Schüsse anderer Teilnehmer erfasst nur, wer den Durchgang erstellt hat oder Resultate bestätigen darf.
  if (match.program.officialKind && participant.userId !== actor.userId && !loaded.isCreator && !actor.can("results.verify")) {
    return coreFail("Amtliches Programm: Schüsse anderer Teilnehmer erfasst nur, wer den Durchgang erstellt hat, oder der Schützenmeister.", "forbidden");
  }

  const stages = parseStages(match.program.stagesJson);
  const stage = stages[input.stageIndex];
  if (!stage) return coreFail("Serie nicht gefunden", "not_found");
  const mode = match.program.scoringMode as ScoringMode;
  const clientUpdatedAt = clampClientTime(input.clientUpdatedAt);

  // Vergleichen und Schreiben unter derselben Zeilensperre wie recomputeMatchTotals: gleichzeitige
  // Speicherungen desselben Teilnehmers laufen nacheinander, keine kann eine andere übersehen.
  const outcome = await db.$transaction(async (tx): Promise<{ ok: true; ignored: boolean; current: StoredStage; total: number } | CoreFail> => {
    const locked = await tx.$queryRaw<Array<{ isOfficial: boolean | number }>>`SELECT isOfficial FROM \`MatchParticipant\` WHERE id = ${participant.id} FOR UPDATE`;
    if (!locked[0]) return coreFail("Teilnehmer nicht gefunden", "not_found");
    if (locked[0].isOfficial && !actor.can("results.verify")) return coreFail(OFFICIAL_LOCKED_MSG, "official_locked");

    const existing = await tx.matchResult.findUnique({ where: { participantId_stageIndex: { participantId: participant.id, stageIndex: input.stageIndex } } });
    // Bereits gespeicherte Schüsse bleiben gültig, auch wenn das Programm seither geändert wurde
    const stored = existing ? parseStoredShots(existing.shotsJson) : undefined;
    // Nur mit Total importierte Serie (keine Einzelschüsse): eine Schusseingabe würde das Total überschreiben.
    if (existing && stored && stored.length === 0 && existing.total !== 0) return coreFail(TOTALS_ONLY_MSG, "invalid");
    const current: StoredStage = { shots: stored ?? [], hits: parseHits(existing?.hitsJson, stored?.length ?? 0) };

    const shots = sanitizeShots(input.shots, stage, mode, stored);
    const complete = shots.length === input.shots.length;
    // Trefferlage: mitgeschickte Lagen gelten (nur Ringwertung). Ohne Angabe (ältere App, Eingabe ohne
    // Scheibe) behalten unveränderte Schüsse ihre gespeicherte Lage. Wurden Einträge verworfen, passen
    // die Listen nicht mehr zusammen, dann gilt ebenfalls der gespeicherte Stand.
    const sentHits = supportsHits(mode) && input.hits && complete ? fitHits(input.hits as Hits, shots.length) : undefined;

    const decision = decideSave(current, { shots, hits: sentHits }, input.base, input.sent ?? []);
    if (decision === "conflict") return { ...coreFail(STAGE_CONFLICT_MSG, "conflict"), current };
    if (decision === "same") return { ok: true, ignored: false, current, total: existing?.total ?? 0 };

    // Zonenwertung: Werte ausserhalb der Zonen der Serie nicht still verwerfen (würde Schüsse verschieben)
    // (Strafen ohne Schuss zählen nicht als Schuss, darum ist die Liste dort länger als stage.shots)
    const limit = stageEntryLimit(stage, mode);
    if (mode === "ZONES" && shots.length !== Math.min(input.shots.length, limit)) {
      const bad = input.shots.slice(0, limit).findIndex((v, i) => shots[i] !== v);
      return coreFail(bad >= 0 ? `Ungültiger Eintrag bei Nr. ${bad + 1} (Zonenwert oder zu viele Schüsse) – bitte diesen Eintrag entfernen.` : "Ungültiger Zonenwert für diese Serie.", "invalid");
    }
    // Ohne Angabe zum Ausgangsstand entscheidet wie bisher der Zeitstempel. Der gespeicherte Stand geht
    // mit zurück, damit das Gerät die Eingabe nicht als gespeichert zeigt.
    if (decision === "legacy" && !incomingWins(existing?.clientUpdatedAt, clientUpdatedAt)) return { ok: true, ignored: true, current, total: existing?.total ?? 0 };

    const total = stageTotal(shots);
    const hits = sentHits === undefined ? carryHits(current.shots, current.hits, shots) : sentHits;
    // Der Zeitstempel geht nie zurück (Gerät mit nachgehender Uhr)
    const at = existing?.clientUpdatedAt && existing.clientUpdatedAt > clientUpdatedAt ? existing.clientUpdatedAt : clientUpdatedAt;
    const data = { shotsJson: JSON.stringify(shots), hitsJson: hitsToJson(hits), total, clientUpdatedAt: at };
    if (existing) await tx.matchResult.update({ where: { id: existing.id }, data });
    else await tx.matchResult.create({ data: { participantId: participant.id, stageIndex: input.stageIndex, ...data } });
    return { ok: true, ignored: false, current: { shots, hits }, total };
  });

  if (!outcome.ok) return outcome;
  if (outcome.ignored) return { ...outcome, matchId: match.id };
  await recomputeMatchTotals(match.id, participant.id);
  if (participant.isOfficial) await refreshOfficialPass(participant.id, match.program);
  revalidatePath(`/scores/matches/${match.id}`);
  return { ...outcome, matchId: match.id };
}

// ---------------------------------------------------------------------------
// Status setzen

const STATUS_UNCHANGED_MS = 1000;
// ---------------------------------------------------------------------------

/**
 * Status setzen, last-write-wins über clientUpdatedAt. Match.updatedAt ändert sich nur bei
 * Statuswechseln (Resultate liegen in eigenen Zeilen) und dient deshalb als Zeitpunkt des
 * letzten Statuswechsels; liegt es (fast) auf createdAt, wurde der Status noch nie geändert.
 */
export async function setMatchStatusCore(actor: ScoreActor, raw: z.input<typeof setMatchStatusInputSchema>, attempt = 0): Promise<{ ok: true; matchId: string; ignored: boolean } | CoreFail> {
  const parsed = setMatchStatusInputSchema.safeParse(raw);
  if (!parsed.success) return coreFail(parsed.error.issues[0]?.message ?? "Ungültige Eingabe", "invalid");
  const loaded = await loadMatchForActor(actor, parsed.data);
  if (!loaded.ok) return loaded;
  const { match } = loaded;
  // Mit amtlich bestätigten Resultaten zählt der Status für den Schiessnachweis: nur der Schützenmeister ändert ihn.
  const hasOfficial = match.participants.some((p) => p.isOfficial);
  if (hasOfficial && !actor.can("results.verify") && match.status !== parsed.data.status) {
    return coreFail("Der Durchgang enthält amtlich bestätigte Resultate: Status ändern nur durch den Schützenmeister.", "official_locked");
  }
  if (match.status === "FINISHED" && parsed.data.status !== "FINISHED") {
    const totalsOnly = await db.matchResult.count({ where: { participant: { matchId: match.id }, shotsJson: "[]", total: { not: 0 } } });
    if (totalsOnly > 0) return coreFail("Dieser Durchgang enthält Serien, die nur mit Total importiert wurden, und kann nicht wieder geöffnet werden.", "invalid");
  }
  const clientUpdatedAt = clampClientTime(parsed.data.clientUpdatedAt);
  const neverChanged = match.updatedAt.getTime() - match.createdAt.getTime() <= STATUS_UNCHANGED_MS;
  if (!neverChanged && clientUpdatedAt.getTime() < match.updatedAt.getTime()) {
    // Neuerer Statuswechsel (z.B. von einem anderen Gerät) bereits gespeichert
    return { ok: true, matchId: match.id, ignored: true };
  }
  if (match.status !== parsed.data.status || clientUpdatedAt.getTime() > match.updatedAt.getTime()) {
    // Zeitpunkt des Wechsels speichern; nie auf/vor createdAt, sonst gälte er als «nie geändert»
    const updatedAt = new Date(Math.max(clientUpdatedAt.getTime(), match.createdAt.getTime() + STATUS_UNCHANGED_MS + 1));
    const finished = parsed.data.status === "FINISHED";
    const res = await db.match.updateMany({
      where: { id: match.id, updatedAt: match.updatedAt },
      // finishedAt: Zeitpunkt des Abschlusses (bleibt beim erneuten Bestätigen), beim Wiedereröffnen leer
      data: { status: parsed.data.status, updatedAt, finishedAt: finished ? (match.status === "FINISHED" && match.finishedAt ? match.finishedAt : updatedAt) : null },
    });
    // Gleichzeitig geändert: neu laden und erneut entscheiden
    if (res.count === 0) return attempt < 3 ? setMatchStatusCore(actor, raw, attempt + 1) : coreFail("Status wurde gleichzeitig geändert", "conflict", true);
    // Sicherheitsnetz: beim Abschliessen alle Totale aus den Serien nachführen
    if (finished) await recomputeMatchTotals(match.id);
    if (hasOfficial && match.status !== parsed.data.status) {
      await audit({
        tenantId: match.tenantId,
        actorId: actor.userId,
        action: finished ? "results.match.finish" : "results.match.reopen",
        entity: "Match",
        entityId: match.id,
        detail: `${match.title ?? match.program.name} · ${finished ? "abgeschlossen" : "wieder geöffnet"} (mit amtlich bestätigten Resultaten)`,
      });
    }
  }
  revalidatePath(`/scores/matches/${match.id}`);
  revalidatePath("/scores");
  return { ok: true, matchId: match.id, ignored: false };
}

// ---------------------------------------------------------------------------
// Batch-Verarbeitung für /api/sync
// ---------------------------------------------------------------------------

export const wireOpSchema = z.object({
  id: z.string().trim().min(1).max(80),
  type: z.enum(["createMatch", "saveStageResult", "setMatchStatus"]),
  tenantId: idString,
  userId: idString,
  payload: z.unknown(),
});
export const syncRequestSchema = z.object({ ops: z.array(wireOpSchema).max(100) });
export type WireOpInput = z.infer<typeof wireOpSchema>;

function matchRefKey(payload: unknown): string {
  const p = (payload ?? {}) as { matchId?: unknown; matchClientId?: unknown };
  return String(p.matchId ?? p.matchClientId ?? "");
}

export async function processSyncOps(user: CurrentUser, ops: WireOpInput[]): Promise<SyncOpResult[]> {
  const actors = new Map<string, ScoreActor | CoreFail>();
  const results: SyncOpResult[] = [];
  /** Durchgänge mit offenem Konflikt: erst nach der Entscheidung abschliessen, sonst wäre die Eingabe verloren */
  const conflicted = new Set<string>();

  // Sequenziell in der übergebenen Reihenfolge: Erstellung vor Resultaten desselben Durchgangs.
  for (const op of ops) {
    try {
      if (op.userId !== user.id) {
        // Operation eines anderen Kontos auf diesem Gerät: liegen lassen, bis sich dieses wieder anmeldet
        results.push({ id: op.id, ok: false, error: "Gehört zu einem anderen Konto", code: "user_mismatch", retry: true });
        continue;
      }
      let actor = actors.get(op.tenantId);
      if (!actor) {
        actor = await scoreActorForTenant(user, op.tenantId);
        actors.set(op.tenantId, actor);
      }
      if ("ok" in actor) {
        results.push({ id: op.id, ok: false, error: actor.error, code: actor.code, retry: actor.retry });
        continue;
      }

      if (op.type === "createMatch") {
        const parsed = createMatchInputSchema.safeParse(op.payload);
        if (!parsed.success || !parsed.data.clientId) {
          results.push({ id: op.id, ok: false, error: parsed.success ? "Client-ID fehlt" : (parsed.error.issues[0]?.message ?? "Ungültige Eingabe"), code: "invalid", retry: false });
          continue;
        }
        const res = await createMatchCore(actor, parsed.data);
        results.push(res.ok ? { id: op.id, ok: true, matchId: res.matchId, mapping: res.mapping ?? undefined } : { id: op.id, ok: false, error: res.error, code: res.code, retry: res.retry });
      } else if (op.type === "saveStageResult") {
        const res = await saveStageResultCore(actor, op.payload as SaveStageResultInput);
        if (res.ok) results.push({ id: op.id, ok: true, matchId: res.matchId, ignored: res.ignored, current: res.current });
        else {
          if (res.code === "conflict") conflicted.add(matchRefKey(op.payload));
          results.push({ id: op.id, ok: false, error: res.error, code: res.code, retry: res.retry, current: res.current });
        }
      } else if (conflicted.has(matchRefKey(op.payload))) {
        results.push({ id: op.id, ok: false, error: STAGE_CONFLICT_MSG, code: "pending_conflict", retry: true });
      } else {
        const res = await setMatchStatusCore(actor, op.payload as z.input<typeof setMatchStatusInputSchema>);
        results.push(res.ok ? { id: op.id, ok: true, matchId: res.matchId, ignored: res.ignored } : { id: op.id, ok: false, error: res.error, code: res.code, retry: res.retry });
      }
    } catch (e) {
      console.error("[sync] Operation fehlgeschlagen", op.type, e);
      results.push({ id: op.id, ok: false, error: "Serverfehler, wird erneut versucht", code: "server_error", retry: true });
    }
  }
  return results;
}

// ---------------------------------------------------------------------------
// Serialisierung für Client / IndexedDB
// ---------------------------------------------------------------------------

export function toScoreMatch(view: MatchView): ScoreMatch {
  return {
    id: view.id,
    clientId: view.clientId ?? null,
    title: view.title,
    date: view.date.toISOString(),
    generatedAt: new Date().toISOString(),
    status: view.status,
    locationNote: view.locationNote,
    createdByName: view.createdBy?.name ?? null,
    canEdit: view.canEdit,
    canDelete: view.canDelete,
    program: view.program,
    participants: view.participants.map((p) => ({
      id: p.id,
      userId: p.userId,
      name: p.name,
      isGuest: p.isGuest,
      note: p.note,
      isMe: p.isMe,
      avatarUrl: p.avatarUrl ?? null,
      results: p.results,
    })),
  };
}
