"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireModule } from "@/lib/tenant";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { displayUserName, formatDate, getRequestLocale, getT, type Locale, type TFunction } from "@/lib/i18n";
import { Prisma } from "@/generated/prisma/client";
import { dateSpan, guestNameKey, isPlaceholderGuest, planGuestAssign, type GuestSkipReason } from "./guest-assign";
import { findAssignableMember, listAssignedGuests, listGuestResults, type GuestResultRow } from "./guest-assign-queries";
import { tCount } from "./ui/labels";

/**
 * Schreibt Resultate anderer Personen: wie der Resultat-Import nur mit «alle Resultate sehen»
 * (Trainer, Vorstand). Amtlich bestätigte Resultate zusätzlich nur mit results.verify.
 */
async function guestContext() {
  const ctx = await requireModule("scores");
  const locale = await getRequestLocale();
  return { ctx, locale, t: getT(locale), allowed: ctx.can("match.viewAll"), canVerify: ctx.can("results.verify") };
}

const id = z.string().min(1).max(64);
const idList = z.array(id).min(1).max(5000).transform((ids) => [...new Set(ids)]);
const TX = { maxWait: 10_000, timeout: 60_000 };

function periodText(rows: readonly { date: Date }[], locale: Locale, t: TFunction): string {
  const span = dateSpan(rows.map((r) => r.date));
  if (!span) return "";
  const from = formatDate(span.from, locale);
  const to = formatDate(span.to, locale);
  return from === to ? from : t("exchange.guest.period", { from, to });
}

/** Deutscher Zeitraum fürs Protokoll. */
const auditPeriod = (rows: readonly { date: Date }[]) => periodText(rows, "de", getT("de"));

function revalidateScores() {
  revalidatePath("/scores", "layout");
  revalidatePath("/federal", "layout");
}

async function memberMatchIds(userId: string, matchIds: string[], tx: Prisma.TransactionClient = db): Promise<Set<string>> {
  if (!matchIds.length) return new Set();
  const rows = await tx.matchParticipant.findMany({ where: { userId, matchId: { in: matchIds } }, select: { matchId: true } });
  return new Set(rows.map((r) => r.matchId));
}

export type GuestAssignPreview = {
  /** Diese Resultate werden zugeordnet (an assignGuestAction zurückgeben) */
  participantIds: string[];
  guest: string;
  member: string;
  period: string;
  results: Array<{ id: string; date: string; program: string }>;
  skipped: Array<{ id: string; date: string; program: string; reason: GuestSkipReason }>;
};

const previewSchema = z.object({ participantId: id, scope: z.enum(["one", "all"]), userId: id });

/** Vorschau: ein Resultat oder alle Resultate desselben Gästenamens im Verein. Schreibt nichts. */
export async function previewGuestAssignAction(input: { participantId: string; scope: "one" | "all"; userId: string }): Promise<ActionResult<GuestAssignPreview>> {
  const { ctx, locale, t, allowed, canVerify } = await guestContext();
  if (!allowed) return fail(t("exchange.guest.err.noRight"));
  const parsed = previewSchema.safeParse(input);
  if (!parsed.success) return fail(t("exchange.guest.err.invalid"));
  const { participantId, scope, userId } = parsed.data;
  const member = await findAssignableMember(ctx.tenant.id, userId);
  if (!member) return fail(t("exchange.guest.err.member"));
  const [picked] = await listGuestResults(ctx.tenant.id, locale, { ids: [participantId] });
  if (!picked) return fail(t("exchange.guest.err.gone"));
  if (scope === "all" && isPlaceholderGuest(picked.guestName)) return fail(t("exchange.guest.placeholderNote", { name: picked.guestName }));

  const key = guestNameKey(picked.guestName);
  const candidates = scope === "one" ? [picked] : (await listGuestResults(ctx.tenant.id, locale)).filter((r) => guestNameKey(r.guestName) === key);
  const plan = planGuestAssign(candidates, { memberMatchIds: await memberMatchIds(member.id, candidates.map((c) => c.matchId)), canVerify });
  const view = (r: GuestResultRow) => ({ id: r.id, date: formatDate(r.date, locale), program: r.program });
  return ok({
    participantIds: plan.assign.map((r) => r.id),
    guest: displayUserName(picked.guestName, t),
    member: member.name,
    period: periodText(plan.assign, locale, t),
    results: plan.assign.map(view),
    skipped: plan.skipped.map((s) => ({ ...view(s.item), reason: s.reason })),
  });
}

const assignSchema = z.object({ participantIds: idList, userId: id });

/**
 * Zuordnen, genau wie in der Vorschau bestätigt: Alles wird unter Sperre der Durchgänge neu geprüft;
 * passt ein Resultat nicht mehr, wird nichts geschrieben.
 */
export async function assignGuestAction(input: { participantIds: string[]; userId: string }): Promise<ActionResult> {
  const { ctx, locale, t, allowed, canVerify } = await guestContext();
  if (!allowed) return fail(t("exchange.guest.err.noRight"));
  const parsed = assignSchema.safeParse(input);
  if (!parsed.success) return fail(t("exchange.guest.err.invalid"));
  const { participantIds, userId } = parsed.data;
  const member = await findAssignableMember(ctx.tenant.id, userId);
  if (!member) return fail(t("exchange.guest.err.member"));
  const rows = await listGuestResults(ctx.tenant.id, locale, { ids: participantIds });
  if (rows.length !== participantIds.length) return fail(t("exchange.guest.err.gone"));
  const guest = rows[0]!.guestName;
  // Gemeinsam nur Resultate desselben, eindeutigen Namens
  if (rows.length > 1 && (isPlaceholderGuest(guest) || rows.some((r) => guestNameKey(r.guestName) !== guestNameKey(guest)))) return fail(t("exchange.guest.err.invalid"));

  const matchIds = [...new Set(rows.map((r) => r.matchId))].sort();
  const done = await db.$transaction(async (tx) => {
    // Sperre: zwei gleichzeitige Zuordnungen dürfen ein Mitglied nicht doppelt in einen Durchgang setzen
    await tx.$queryRaw`SELECT id FROM \`Match\` WHERE id IN (${Prisma.join(matchIds)}) ORDER BY id FOR UPDATE`;
    const fresh = await tx.matchParticipant.findMany({ where: { id: { in: participantIds }, userId: null, match: { tenantId: ctx.tenant.id } }, select: { id: true, matchId: true, isOfficial: true } });
    const plan = planGuestAssign(fresh, { memberMatchIds: await memberMatchIds(member.id, matchIds, tx), canVerify });
    if (plan.assign.length !== participantIds.length) return false;
    // Ohne erfassten Namen «Gast» festhalten, damit die Zuordnung rückgängig gemacht werden kann
    await tx.matchParticipant.updateMany({ where: { id: { in: participantIds }, guestName: null }, data: { guestName: "Gast" } });
    await tx.matchParticipant.updateMany({ where: { id: { in: participantIds } }, data: { userId: member.id } });
    return true;
  }, TX);
  if (!done) return fail(t("exchange.guest.err.changed"));

  await audit({
    tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "scores.guest.assign", entity: "MatchParticipant", entityId: participantIds[0],
    detail: `Gast «${guest}» → ${member.name}: ${rows.length} ${rows.length === 1 ? "Resultat" : "Resultate"} (${auditPeriod(rows)})${rows.some((r) => r.isOfficial) ? ", davon amtlich bestätigt" : ""}`,
  });
  revalidateScores();
  return ok(undefined, tCount(t, "exchange.guest.msg.assigned", rows.length));
}

/**
 * Zuordnung rückgängig: Die Resultate gehören wieder dem Gast mit dem alten Namen. Amtliche
 * Bestätigungen werden dabei aufgehoben (Gäste können nicht bestätigt sein), nur mit results.verify.
 */
export async function undoGuestAssignAction(input: { participantIds: string[] }): Promise<ActionResult> {
  const { ctx, locale, t, allowed, canVerify } = await guestContext();
  if (!allowed) return fail(t("exchange.guest.err.noRight"));
  const parsed = z.object({ participantIds: idList }).safeParse(input);
  if (!parsed.success) return fail(t("exchange.guest.err.invalid"));
  const { participantIds } = parsed.data;
  const rows = await listAssignedGuests(ctx.tenant.id, locale, { ids: participantIds });
  if (rows.length !== participantIds.length) return fail(t("exchange.guest.err.undoGone"));

  const problem = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`MatchParticipant\` WHERE id IN (${Prisma.join([...participantIds].sort())}) ORDER BY id FOR UPDATE`;
    const fresh = await tx.matchParticipant.findMany({
      where: { id: { in: participantIds }, userId: { not: null }, guestName: { not: null }, match: { tenantId: ctx.tenant.id } },
      select: { isOfficial: true },
    });
    if (fresh.length !== participantIds.length) return "undoGone";
    if (!canVerify && fresh.some((r) => r.isOfficial)) return "undoOfficial";
    const linked = (await tx.qualification.count({ where: { sourceParticipantId: { in: participantIds } } })) + (await tx.courseResult.count({ where: { matchParticipantId: { in: participantIds } } }));
    if (linked) return "undoLinked";
    await tx.matchParticipant.updateMany({
      where: { id: { in: participantIds } },
      data: { userId: null, isOfficial: false, attempt: null, passed: null, verifiedById: null, verifiedAt: null },
    });
    return null;
  }, TX);
  if (problem) return fail(t(`exchange.guest.err.${problem}`));

  const names = [...new Set(rows.map((r) => `${r.memberName ?? "?"} → Gast «${r.guestName}»`))].join(", ");
  await audit({
    tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "scores.guest.unassign", entity: "MatchParticipant", entityId: participantIds[0],
    detail: `${names}: ${rows.length} ${rows.length === 1 ? "Resultat" : "Resultate"} (${auditPeriod(rows)})${rows.some((r) => r.isOfficial) ? ", amtliche Bestätigung aufgehoben" : ""}`,
  });
  revalidateScores();
  return ok(undefined, tCount(t, "exchange.guest.msg.undone", rows.length));
}
