"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { getRequestLocale, getT, type TFunction } from "@/lib/i18n";
import { notify } from "@/lib/notify";
import { addDays, todayZurich } from "@/lib/time";
import { requireChampionshipAdmin, type ChampionshipCtx } from "@/modules/championship/guard";
import { dbFromDay } from "@/modules/championship/queries";
import { MAX_ENTRIES, MIN_ENTRIES, firstRound, roundCount, splitRounds } from "./bracket";
import { getContest, loadBracket, loadContestScores, selectableMembers } from "./queries";
import { contestSchema, drawSchema, duelSchema, roundsInOrder, roundsSchema, teamsSchema } from "./types";

const tr = async () => getT(await getRequestLocale());
const path = (id: string) => `/championship/contests/${id}`;

function invalid(t: TFunction, error: z.ZodError): ActionResult<never> {
  const fe: Record<string, string> = {};
  // Unbekannte (technische) Meldungen nie anzeigen
  for (const i of error.issues) fe[String(i.path[0] ?? "form")] ??= t(i.message.startsWith("club.") ? i.message : "club.contest.v.form");
  return fail(Object.values(fe)[0] ?? t("club.contest.v.form"), fe);
}

function revalidate(id?: string) {
  revalidatePath("/championship");
  revalidatePath("/championship/contests");
  if (id) revalidatePath(path(id), "layout");
}

async function log(ctx: ChampionshipCtx, action: string, id: string, detail?: string) {
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: `contest.${action}`, entity: "Contest", entityId: id, detail });
}

export async function saveContestAction(contestId: string | null, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const t = await tr();
  const ctx = await requireChampionshipAdmin();
  const tenantId = ctx.tenant.id;
  const parsed = contestSchema.safeParse({
    name: fd.get("name") ?? "", kind: fd.get("kind"), programId: fd.get("programId") ?? "", startsOn: fd.get("startsOn") ?? "", endsOn: fd.get("endsOn") ?? "",
    pick: fd.get("pick"), officialOnly: fd.get("officialOnly") === "on", thirdPlace: fd.get("thirdPlace") === "on", countBest: fd.get("countBest"), rulesText: fd.get("rulesText"),
  });
  if (!parsed.success) return invalid(t, parsed.error);
  const { kind, ...v } = parsed.data;
  if (!(await db.program.findFirst({ where: { id: v.programId, OR: [{ tenantId: null }, { tenantId }] }, select: { id: true } }))) return fail(t("club.contest.v.program"), { programId: t("club.contest.v.program") });
  const data = { ...v, startsOn: dbFromDay(v.startsOn)!, endsOn: dbFromDay(v.endsOn)! };
  let id = contestId;
  if (id) {
    const c = await db.contest.findFirst({ where: { id: String(id), tenantId }, select: { id: true, kind: true, _count: { select: { duels: true } } } });
    if (!c) return fail(t("club.contest.err.notFound"));
    // Ist der Cup ausgelost, gelten die Daten der Runden
    const { startsOn, endsOn, ...rest } = data;
    await db.contest.update({ where: { id: c.id }, data: { ...rest, countBest: c.kind === "TEAM" ? v.countBest : null, thirdPlace: c.kind === "CUP" && v.thirdPlace, ...(c._count.duels ? {} : { startsOn, endsOn }) } });
    await log(ctx, "update", c.id, v.name);
  } else {
    id = (await db.contest.create({ data: { ...data, kind, countBest: kind === "TEAM" ? v.countBest : null, thirdPlace: kind === "CUP" && v.thirdPlace, tenantId } })).id;
    await log(ctx, "create", id, v.name);
  }
  revalidate(id);
  redirect(contestId ? path(id) : `${path(id)}/setup`);
}

export async function saveTeamsAction(contestId: string, raw: unknown): Promise<ActionResult> {
  const t = await tr();
  const ctx = await requireChampionshipAdmin();
  const c = await getContest(ctx.tenant.id, String(contestId));
  if (!c || c.kind !== "TEAM") return fail(t("club.contest.err.notFound"));
  const parsed = teamsSchema.safeParse(raw);
  if (!parsed.success) return invalid(t, parsed.error);
  const teams = parsed.data;
  if (new Set(teams.map((x) => x.name.toLocaleLowerCase("de-CH"))).size !== teams.length) return fail(t("club.contest.v.teamSame"));
  const all = teams.flatMap((x) => x.userIds);
  if (new Set(all).size !== all.length) return fail(t("club.contest.v.memberTwice"));
  const allowed = new Set((await selectableMembers(ctx.tenant.id, c.teams.flatMap((x) => x.members))).map((m) => m.id));
  if (all.some((u) => !allowed.has(u))) return fail(t("club.contest.v.memberUnknown"));
  await db.$transaction(async (tx) => {
    await tx.contestTeam.deleteMany({ where: { contestId: c.id } });
    for (const [i, team] of teams.entries()) {
      await tx.contestTeam.create({ data: { contestId: c.id, name: team.name, sortOrder: i, members: { create: team.userIds.map((userId, j) => ({ userId, contestId: c.id, sortOrder: j })) } } });
    }
  });
  await log(ctx, "teams", c.id, `${teams.length} Gruppen`);
  revalidate(c.id);
  return ok(undefined, t("club.contest.saved"));
}

/** Teilnehmende festlegen und auslosen. Ersetzt eine bestehende Auslosung ganz. */
export async function drawCupAction(contestId: string, raw: unknown): Promise<ActionResult> {
  const t = await tr();
  const ctx = await requireChampionshipAdmin();
  const c = await getContest(ctx.tenant.id, String(contestId));
  if (!c || c.kind !== "CUP") return fail(t("club.contest.err.notFound"));
  const parsed = drawSchema.safeParse(raw);
  if (!parsed.success) return invalid(t, parsed.error);
  const { mode } = parsed.data;
  const userIds = [...new Set(parsed.data.userIds)];
  const guests = parsed.data.guests;
  const n = userIds.length + guests.length;
  if (n < MIN_ENTRIES) return fail(t("club.contest.v.entriesMin"));
  if (n > MAX_ENTRIES) return fail(t("club.contest.v.entriesMax"));
  const allowed = new Set((await selectableMembers(ctx.tenant.id, c.entries.flatMap((e) => (e.userId ? [{ userId: e.userId, name: e.name }] : [])))).map((m) => m.id));
  if (userIds.some((u) => !allowed.has(u))) return fail(t("club.contest.v.memberUnknown"));
  const rounds = roundCount(n);
  const windows = splitRounds(c.startsOn, c.endsOn, rounds);
  if (!roundsInOrder(windows)) return fail(t("club.contest.v.tooShort", { n: rounds }));

  let order: Array<{ userId?: string; guestName?: string }> = [...userIds.map((userId) => ({ userId })), ...guests.map((guestName) => ({ guestName }))];
  // Fisher-Yates mit sicherem Zufall; beim Setzen nach Stärke entscheidet das Los nur bei gleichem Resultat
  for (let i = order.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  if (mode === "STRENGTH") {
    const today = todayZurich();
    const scores = await loadContestScores(ctx.tenant.id, { programId: c.programId, officialOnly: false, from: addDays(today, -365), to: today, userIds });
    const best = new Map<string, number>();
    for (const s of scores) best.set(s.userId, Math.max(best.get(s.userId) ?? -Infinity, s.score));
    const val = (e: { userId?: string }) => (e.userId ? (best.get(e.userId) ?? -1) : -1);
    order = order.sort((a, b) => val(b) - val(a));
  }
  await db.$transaction(async (tx) => {
    // Sperre: Zwei gleichzeitige Auslosungen dürfen sich nicht vermischen
    await tx.$queryRaw`SELECT id FROM \`Contest\` WHERE id = ${c.id} FOR UPDATE`;
    await tx.contestDuel.deleteMany({ where: { contestId: c.id } });
    await tx.contestRound.deleteMany({ where: { contestId: c.id } });
    await tx.contestEntry.deleteMany({ where: { contestId: c.id } });
    const ids: string[] = [];
    for (const [i, e] of order.entries()) ids.push((await tx.contestEntry.create({ data: { contestId: c.id, seed: i + 1, userId: e.userId ?? null, guestName: e.guestName ?? null } })).id);
    await tx.contestRound.createMany({ data: windows.map((w) => ({ contestId: c.id, round: w.round, startsOn: dbFromDay(w.from)!, endsOn: dbFromDay(w.to)! })) });
    await tx.contestDuel.createMany({ data: firstRound(ids).map((d) => ({ contestId: c.id, round: 1, ...d })) });
  });
  await log(ctx, "draw", c.id, `${n} Teilnehmende, ${mode === "RANDOM" ? "zufällig" : "nach Stärke"}`);
  revalidate(c.id);
  return ok(undefined, t("club.contest.drawn"));
}

export async function saveRoundsAction(contestId: string, raw: unknown): Promise<ActionResult> {
  const t = await tr();
  const ctx = await requireChampionshipAdmin();
  const c = await getContest(ctx.tenant.id, String(contestId));
  if (!c || c.kind !== "CUP") return fail(t("club.contest.err.notFound"));
  const parsed = roundsSchema.safeParse(raw);
  if (!parsed.success) return invalid(t, parsed.error);
  const list = [...parsed.data].sort((a, b) => a.round - b.round);
  if (list.length !== c.rounds.length || !roundsInOrder(list)) return fail(t("club.contest.v.rounds"));
  await db.$transaction([
    ...list.map((r) => db.contestRound.update({ where: { contestId_round: { contestId: c.id, round: r.round } }, data: { startsOn: dbFromDay(r.from)!, endsOn: dbFromDay(r.to)! } })),
    db.contest.update({ where: { id: c.id }, data: { startsOn: dbFromDay(list[0]!.from)!, endsOn: dbFromDay(list[list.length - 1]!.to)! } }),
  ]);
  await log(ctx, "rounds", c.id);
  revalidate(c.id);
  return ok(undefined, t("club.contest.saved"));
}

/** Resultat oder Sieger von Hand setzen; alles leer = zurück zur automatischen Berechnung. */
export async function setDuelAction(contestId: string, raw: unknown): Promise<ActionResult> {
  const t = await tr();
  const ctx = await requireChampionshipAdmin();
  const c = await getContest(ctx.tenant.id, String(contestId));
  const parsed = duelSchema.safeParse(raw);
  if (!parsed.success) return invalid(t, parsed.error);
  const v = parsed.data;
  const bracket = c && c.kind === "CUP" ? await loadBracket(ctx.tenant.id, c) : null;
  const duel = bracket?.rounds[v.round - 1]?.[v.position];
  if (!c || !duel?.a || !duel.b) return fail(t("club.contest.err.duel"));
  // Paarung mitspeichern: Ändert sich der Gegner später, gilt der Eintrag nicht mehr (siehe resolveBracket)
  const values = { aScore: v.aScore, bScore: v.bScore, winner: v.winner, aEntryId: duel.a.entryId, bEntryId: duel.b.entryId };
  await db.contestDuel.upsert({
    where: { contestId_round_position: { contestId: c.id, round: v.round, position: v.position } },
    create: { contestId: c.id, round: v.round, position: v.position, ...values },
    update: values,
  });
  await log(ctx, "duel", c.id, `Runde ${v.round}, Duell ${v.position + 1}: ${v.aScore ?? "–"} : ${v.bScore ?? "–"}${v.winner ? `, Sieger ${v.winner}` : ""}`);
  revalidate(c.id);
  return ok(undefined, t("club.contest.saved"));
}

export async function setContestPublishedAction(contestId: string, published: boolean): Promise<ActionResult> {
  const t = await tr();
  const ctx = await requireChampionshipAdmin();
  const c = await getContest(ctx.tenant.id, String(contestId));
  if (!c) return fail(t("club.contest.err.notFound"));
  await db.contest.update({ where: { id: c.id }, data: { isPublished: !!published } });
  await log(ctx, published ? "publish" : "unpublish", c.id, c.name);
  const userIds = [...c.teams.flatMap((x) => x.members.map((m) => m.userId)), ...c.entries.flatMap((e) => (e.userId ? [e.userId] : []))].filter((u) => u !== ctx.user.id);
  if (published && !c.isPublished && userIds.length) {
    const de = getT("de");
    await notify({
      tenantId: ctx.tenant.id, userIds, topic: "announcements", email: false, url: path(c.id), tag: `contest:${c.id}`,
      title: c.name, body: de(`club.contest.notify.${c.kind}`), i18n: { title: "club.contest.notify.title", body: `club.contest.notify.${c.kind}`, vars: { name: c.name } },
    });
  }
  revalidate(c.id);
  return ok(undefined, t(published ? "club.contest.publishedMsg" : "club.contest.unpublishedMsg"));
}

export async function deleteContestAction(contestId: string): Promise<ActionResult> {
  const t = await tr();
  const ctx = await requireChampionshipAdmin();
  const c = await db.contest.findFirst({ where: { id: String(contestId), tenantId: ctx.tenant.id }, select: { id: true, name: true } });
  if (!c) return fail(t("club.contest.err.notFound"));
  await db.contest.delete({ where: { id: c.id } });
  await log(ctx, "delete", c.id, c.name);
  revalidate();
  redirect("/championship/contests");
}
