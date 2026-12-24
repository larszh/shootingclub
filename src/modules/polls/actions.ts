"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { throttle } from "@/lib/auth";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { getRequestLocale, getT, type TFunction } from "@/lib/i18n";
import { requireModule } from "@/lib/tenant";
import { canVoteIn } from "./queries";
import { notifyPoll } from "./service";
import { MAX_OPTIONS, checkAnswers, closesAtOf, isPollClosed, parseChoiceOptions, parseDateOptions, pollCreateSchema, pollMetaSchema } from "./types";

const tr = async () => getT(await getRequestLocale());

function invalid(t: TFunction, error: z.ZodError): ActionResult<never> {
  const fe: Record<string, string> = {};
  for (const i of error.issues) fe[String(i.path[0] ?? "form")] ??= t(i.message);
  return fail(Object.values(fe)[0] ?? t("club.poll.v.form"), fe);
}

async function manager() {
  const ctx = await requireModule("events");
  return ctx.can("events.manage") ? ctx : null;
}

const strings = (fd: FormData, name: string) => fd.getAll(name).map((v) => (typeof v === "string" ? v : ""));
const metaOf = (fd: FormData) => ({
  title: fd.get("title") ?? "", description: fd.get("description") ?? "", results: fd.get("results"), audience: fd.get("audience"),
  closesDate: fd.get("closesDate") ?? "", closesTime: fd.get("closesTime") ?? "",
});

function revalidatePoll(id?: string) {
  revalidatePath("/events");
  revalidatePath("/events/polls");
  revalidatePath("/");
  if (id) revalidatePath(`/events/polls/${id}`);
}

export async function createPollAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const t = await tr();
  const ctx = await manager();
  if (!ctx) return fail(t("club.poll.err.denied"));
  const parsed = pollCreateSchema.safeParse({
    ...metaOf(fd), kind: fd.get("kind"), multiple: fd.get("multiple") === "on", anonymous: fd.get("anonymous") === "on", notify: fd.get("notify") === "on",
  });
  if (!parsed.success) return invalid(t, parsed.error);
  const v = parsed.data;
  const options = v.kind === "DATE" ? parseDateOptions(strings(fd, "date"), strings(fd, "time")) : parseChoiceOptions(strings(fd, "option"));
  if (!options.ok) return fail(t(options.error), { options: t(options.error) });
  const closesAt = closesAtOf(v.closesDate, v.closesTime);
  if (closesAt && closesAt.getTime() <= Date.now()) return fail(t("club.poll.v.closesPast"), { closesDate: t("club.poll.v.closesPast") });
  const poll = await db.poll.create({
    data: {
      tenantId: ctx.tenant.id, createdById: ctx.user.id, title: v.title, description: v.description ?? null, kind: v.kind,
      multiple: v.kind === "CHOICE" && v.multiple, anonymous: v.anonymous, results: v.results, audience: v.audience, closesAt,
      options: { create: options.options.map((o, i) => ({ ...o, sortOrder: i })) },
    },
  });
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "poll.create", entity: "Poll", entityId: poll.id, detail: poll.title });
  if (v.notify) void notifyPoll(poll, "new", ctx.user.id).catch(() => undefined);
  revalidatePoll();
  redirect(`/events/polls/${poll.id}`);
}

/** Titel, Text, Ende und Sichtbarkeit ändern. Art und «anonym» bleiben: Wer abgestimmt hat, verlässt sich darauf. */
export async function updatePollAction(pollId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const t = await tr();
  const ctx = await manager();
  if (!ctx) return fail(t("club.poll.err.denied"));
  const parsed = pollMetaSchema.safeParse(metaOf(fd));
  if (!parsed.success) return invalid(t, parsed.error);
  const v = parsed.data;
  const existing = await db.poll.findFirst({ where: { id: String(pollId), tenantId: ctx.tenant.id }, include: { options: { select: { id: true, label: true, startsAt: true } } } });
  if (!existing) return fail(t("club.poll.err.notFound"));
  const extra = existing.kind === "DATE" ? parseDateOptions(strings(fd, "date"), strings(fd, "time"), 0) : parseChoiceOptions(strings(fd, "option"), 0);
  if (!extra.ok) return fail(t(extra.error), { options: t(extra.error) });
  if (existing.options.length + extra.options.length > MAX_OPTIONS) return fail(t("club.poll.v.optionsMax"), { options: t("club.poll.v.optionsMax") });
  const known = new Set(existing.options.map((o) => o.label.toLocaleLowerCase("de-CH")));
  if (extra.options.some((o) => known.has(o.label.toLocaleLowerCase("de-CH")))) return fail(t("club.poll.v.optionsSame"), { options: t("club.poll.v.optionsSame") });
  await db.poll.update({
    where: { id: existing.id },
    data: {
      title: v.title, description: v.description ?? null, results: v.results, audience: v.audience, closesAt: closesAtOf(v.closesDate, v.closesTime),
      options: { create: extra.options.map((o, i) => ({ ...o, sortOrder: existing.options.length + i })) },
    },
  });
  if (existing.kind === "DATE" && extra.options.length) {
    // Termine bleiben nach Datum sortiert
    const all = await db.pollOption.findMany({ where: { pollId: existing.id }, orderBy: { startsAt: "asc" }, select: { id: true } });
    await db.$transaction(all.map((o, i) => db.pollOption.update({ where: { id: o.id }, data: { sortOrder: i } })));
  }
  revalidatePoll(existing.id);
  redirect(`/events/polls/${existing.id}`);
}

export async function votePollAction(pollId: string, raw: Array<{ optionId: string; value: string }>): Promise<ActionResult> {
  const t = await tr();
  const ctx = await requireModule("events");
  if (throttle(`poll-vote:${ctx.user.id}`, 60, 600_000)) return fail(t("club.poll.err.tooMany"));
  if (!Array.isArray(raw) || raw.length > MAX_OPTIONS) return fail(t("club.poll.v.form"));
  const poll = await db.poll.findFirst({ where: { id: String(pollId), tenantId: ctx.tenant.id }, include: { options: { select: { id: true } } } });
  if (!poll || !canVoteIn(ctx, poll.audience)) return fail(t("club.poll.err.notFound"));
  const checked = checkAnswers({ kind: poll.kind, multiple: poll.multiple, optionIds: poll.options.map((o) => o.id) }, raw.map((a) => ({ optionId: String(a?.optionId), value: String(a?.value) })));
  if (!checked.ok) return fail(t(checked.error));
  const done = await db.$transaction(async (tx) => {
    // Sperre: gleichzeitige Klicks derselben Person und «Schliessen» laufen nacheinander
    await tx.$queryRaw`SELECT id FROM \`Poll\` WHERE id = ${poll.id} FOR UPDATE`;
    const now = await tx.poll.findUnique({ where: { id: poll.id }, select: { closesAt: true, closedAt: true } });
    if (!now || isPollClosed(now, new Date())) return false;
    await tx.pollVote.deleteMany({ where: { pollId: poll.id, userId: ctx.user.id } });
    if (checked.answers.length) await tx.pollVote.createMany({ data: checked.answers.map((a) => ({ ...a, pollId: poll.id, userId: ctx.user.id })) });
    return true;
  });
  if (!done) return fail(t("club.poll.err.closed"));
  revalidatePoll(poll.id);
  return ok(undefined, t(checked.answers.length ? "club.poll.voted" : "club.poll.withdrawn"));
}

export async function setPollClosedAction(pollId: string, closed: boolean): Promise<ActionResult> {
  const t = await tr();
  const ctx = await manager();
  if (!ctx) return fail(t("club.poll.err.denied"));
  const poll = await db.poll.findFirst({ where: { id: String(pollId), tenantId: ctx.tenant.id }, select: { id: true, title: true, closesAt: true } });
  if (!poll) return fail(t("club.poll.err.notFound"));
  const expired = !!poll.closesAt && poll.closesAt.getTime() <= Date.now();
  await db.poll.update({ where: { id: poll.id }, data: closed ? { closedAt: new Date() } : { closedAt: null, ...(expired ? { closesAt: null } : {}) } });
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: closed ? "poll.close" : "poll.reopen", entity: "Poll", entityId: poll.id, detail: poll.title });
  revalidatePoll(poll.id);
  return ok(undefined, t(closed ? "club.poll.closedMsg" : "club.poll.reopenedMsg"));
}

export async function remindPollAction(pollId: string): Promise<ActionResult> {
  const t = await tr();
  const ctx = await manager();
  if (!ctx) return fail(t("club.poll.err.denied"));
  const poll = await db.poll.findFirst({ where: { id: String(pollId), tenantId: ctx.tenant.id } });
  if (!poll) return fail(t("club.poll.err.notFound"));
  if (isPollClosed(poll, new Date())) return fail(t("club.poll.err.closed"));
  if (throttle(`poll-remind:${poll.id}`, 1, 6 * 3_600_000)) return fail(t("club.poll.err.remindedAlready"));
  const n = await notifyPoll(poll, "remind", ctx.user.id);
  return ok(undefined, t(`club.poll.reminded.${n === 1 ? "one" : "other"}`, { n }));
}

export async function deletePollAction(pollId: string): Promise<ActionResult> {
  const t = await tr();
  const ctx = await manager();
  if (!ctx) return fail(t("club.poll.err.denied"));
  const poll = await db.poll.findFirst({ where: { id: String(pollId), tenantId: ctx.tenant.id }, select: { id: true, title: true } });
  if (!poll) return fail(t("club.poll.err.notFound"));
  await db.poll.delete({ where: { id: poll.id } });
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "poll.delete", entity: "Poll", entityId: poll.id, detail: poll.title });
  revalidatePoll();
  redirect("/events/polls");
}
