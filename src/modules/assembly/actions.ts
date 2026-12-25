"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { getRequestLocale, getT, getTenantLocale, type Locale } from "@/lib/i18n";
import { accessStatusWhere } from "@/lib/membership-access";
import { notify } from "@/lib/notify";
import { requireModule } from "@/lib/tenant";
import { longDateL, whenLabelL } from "@/modules/events/ui/i18n";
import { MEMBER_STATUSES } from "@/modules/members/types";
import { ITEM_KINDS, MAJORITIES, TEMPLATE, attendanceTotals, parseVotingStatuses, tooManyVotes } from "./rules";

const tr = async () => getT(await getRequestLocale());
const MAX_ITEMS = 60;

function refresh(eventId: string) {
  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/assembly`, "layout");
}

/** Versammlung des eigenen Vereins, nur für Verantwortliche. `edit`: ein veröffentlichtes Protokoll ist gesperrt. */
async function managed(id: string, opts: { edit?: boolean } = {}) {
  const t = await tr();
  const ctx = await requireModule("events");
  if (!ctx.can("events.manage")) return { error: fail(t("club.gv.err.denied")) } as const;
  const a = await db.assembly.findFirst({ where: { id: String(id), tenantId: ctx.tenant.id }, include: { event: { select: { id: true, title: true, startsAt: true, endsAt: true, allDay: true } } } });
  if (!a) return { error: fail(t("club.gv.err.gone")) } as const;
  if (opts.edit && a.minutesPublishedAt) return { error: fail(t("club.gv.err.locked")) } as const;
  return { ctx, a, t } as const;
}

export async function startAssemblyAction(eventId: string, withTemplate: boolean): Promise<ActionResult> {
  const t = await tr();
  const ctx = await requireModule("events");
  if (!ctx.can("events.manage")) return fail(t("club.gv.err.denied"));
  const event = await db.event.findFirst({ where: { id: String(eventId), tenantId: ctx.tenant.id }, select: { id: true } });
  if (!event) return fail(t("club.gv.err.gone"));
  // Vorlage in der Sprache des Vereins: Die Traktanden lesen alle Mitglieder.
  const tt = getT(await getTenantLocale(ctx.tenant.id));
  try {
    await db.assembly.create({
      data: { tenantId: ctx.tenant.id, eventId: event.id, items: withTemplate ? { create: TEMPLATE.map((x, i) => ({ kind: x.kind, title: tt(`club.gv.tpl.${x.key}`), sortOrder: i })) } : undefined },
    });
  } catch (e) {
    // Doppelklick: gibt es schon
    if ((e as { code?: string }).code !== "P2002") throw e;
  }
  refresh(event.id);
  redirect(`/events/${event.id}/assembly/manage`);
}

const text = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const itemSchema = z.object({ title: z.string().trim().min(2).max(190), kind: z.enum(ITEM_KINDS), description: text(5000), majority: z.enum(MAJORITIES) });

export async function saveItemAction(assemblyId: string, itemId: string | null, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const m = await managed(assemblyId, { edit: true });
  if (m.error) return m.error;
  const parsed = itemSchema.safeParse({ title: fd.get("title") ?? "", kind: fd.get("kind"), description: fd.get("description") ?? "", majority: fd.get("majority") ?? "PRESENT" });
  if (!parsed.success) return fail(m.t("club.gv.err.title"), { title: m.t("club.gv.err.title") });
  if (itemId) {
    const old = await db.assemblyItem.findFirst({ where: { id: itemId, assemblyId: m.a.id }, select: { kind: true, majority: true } });
    if (!old) return fail(m.t("club.gv.err.gone"));
    // Andere Art oder andere Mehrheit: Das alte Ergebnis passt nicht mehr.
    const reset = old.kind !== parsed.data.kind || old.majority !== parsed.data.majority ? { yes: null, no: null, abstain: null, presentCount: null, result: null } : {};
    await db.assemblyItem.update({ where: { id: itemId }, data: { ...parsed.data, ...reset } });
  } else {
    const last = await db.assemblyItem.aggregate({ where: { assemblyId: m.a.id }, _max: { sortOrder: true }, _count: true });
    if (last._count >= MAX_ITEMS) return fail(m.t("club.gv.err.many", { n: MAX_ITEMS }));
    await db.assemblyItem.create({ data: { ...parsed.data, assemblyId: m.a.id, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
  }
  refresh(m.a.eventId);
  return ok(undefined, m.t("club.gv.saved"));
}

export async function deleteItemAction(assemblyId: string, itemId: string): Promise<ActionResult> {
  const m = await managed(assemblyId, { edit: true });
  if (m.error) return m.error;
  await db.assemblyItem.deleteMany({ where: { id: String(itemId), assemblyId: m.a.id } });
  refresh(m.a.eventId);
  return ok(undefined, m.t("club.gv.itemDeleted"));
}

export async function moveItemAction(assemblyId: string, itemId: string, dir: "up" | "down"): Promise<ActionResult> {
  const m = await managed(assemblyId, { edit: true });
  if (m.error) return m.error;
  const items = await db.assemblyItem.findMany({ where: { assemblyId: m.a.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const i = items.findIndex((x) => x.id === itemId);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= items.length) return ok();
  [items[i], items[j]] = [items[j]!, items[i]!];
  await db.$transaction(items.map((x, n) => db.assemblyItem.update({ where: { id: x.id }, data: { sortOrder: n } })));
  refresh(m.a.eventId);
  return ok();
}

const count = z.string().trim().regex(/^\d{0,4}$/).transform((v) => (v === "" ? null : Number(v)));
const minutesSchema = z.object({ minutes: text(10_000), yes: count, no: count, abstain: count, result: z.enum(["ACCEPTED", "REJECTED", ""]) });

/** Protokolltext und, bei Abstimmungen, das Ergebnis. Ohne Zahlen ist auch ein offensichtliches Mehr möglich. */
export async function saveMinutesAction(assemblyId: string, itemId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const m = await managed(assemblyId, { edit: true });
  if (m.error) return m.error;
  const item = await db.assemblyItem.findFirst({ where: { id: String(itemId), assemblyId: m.a.id } });
  if (!item) return fail(m.t("club.gv.err.gone"));
  const parsed = minutesSchema.safeParse({ minutes: fd.get("minutes") ?? "", yes: fd.get("yes") ?? "", no: fd.get("no") ?? "", abstain: fd.get("abstain") ?? "", result: fd.get("result") ?? "" });
  if (!parsed.success) return fail(m.t("club.gv.err.numbers"));
  const v = parsed.data;
  const counted = item.kind !== "INFO" && [v.yes, v.no, v.abstain].some((n) => n !== null);
  let presentCount: number | null = null;
  if (counted) {
    // Zahl der Anwesenden beim ersten Erfassen festhalten: Später gehen Leute nach Hause.
    presentCount = item.presentCount ?? attendanceTotals(await db.assemblyAttendee.findMany({ where: { assemblyId: m.a.id }, select: { state: true, canVote: true } })).voters;
    const c = { yes: v.yes ?? 0, no: v.no ?? 0, abstain: v.abstain ?? 0 };
    if (tooManyVotes(c, presentCount)) {
      // Präsenz wurde vielleicht inzwischen nachgeführt
      presentCount = attendanceTotals(await db.assemblyAttendee.findMany({ where: { assemblyId: m.a.id }, select: { state: true, canVote: true } })).voters;
      if (tooManyVotes(c, presentCount)) return fail(m.t("club.gv.err.tooMany", { n: c.yes + c.no + c.abstain, present: presentCount }));
    }
  }
  await db.assemblyItem.update({
    where: { id: item.id },
    data: {
      minutes: v.minutes, yes: counted ? (v.yes ?? 0) : null, no: counted ? (v.no ?? 0) : null, abstain: counted ? (v.abstain ?? 0) : null, presentCount,
      result: item.kind === "INFO" ? null : v.result || null,
    },
  });
  refresh(m.a.eventId);
  return ok(undefined, m.t("club.gv.saved"));
}

const headSchema = z.object({ chair: text(190), secretary: text(190), counters: text(190) });

export async function saveHeadAction(assemblyId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const m = await managed(assemblyId, { edit: true });
  if (m.error) return m.error;
  const parsed = headSchema.safeParse({ chair: fd.get("chair") ?? "", secretary: fd.get("secretary") ?? "", counters: fd.get("counters") ?? "" });
  if (!parsed.success) return fail(m.t("club.gv.err.long"));
  await db.assembly.update({ where: { id: m.a.id }, data: parsed.data });
  refresh(m.a.eventId);
  return ok(undefined, m.t("club.gv.saved"));
}

/** Wer stimmt, nach Mitgliederstatus. Schon erfasste Anwesende werden angepasst. */
export async function saveVotingStatusesAction(assemblyId: string, statuses: string[]): Promise<ActionResult> {
  const m = await managed(assemblyId, { edit: true });
  if (m.error) return m.error;
  const list = MEMBER_STATUSES.filter((s) => s !== "LEFT" && statuses.includes(s));
  if (!list.length) return fail(m.t("club.gv.err.noVoters"));
  const voters = (await db.membership.findMany({ where: { tenantId: m.a.tenantId, status: { in: list } }, select: { userId: true } })).map((x) => x.userId);
  await db.$transaction([
    db.assembly.update({ where: { id: m.a.id }, data: { votingStatuses: list.join(",") } }),
    db.assemblyAttendee.updateMany({ where: { assemblyId: m.a.id, userId: { in: voters } }, data: { canVote: true } }),
    db.assemblyAttendee.updateMany({ where: { assemblyId: m.a.id, userId: { notIn: voters } }, data: { canVote: false } }),
  ]);
  refresh(m.a.eventId);
  return ok(undefined, m.t("club.gv.saved"));
}

export async function setAttendanceAction(assemblyId: string, userId: string, input: { state: "PRESENT" | "EXCUSED" | null; canVote?: boolean }): Promise<ActionResult> {
  const m = await managed(assemblyId, { edit: true });
  if (m.error) return m.error;
  if (input.state !== "PRESENT" && input.state !== "EXCUSED") {
    await db.assemblyAttendee.deleteMany({ where: { assemblyId: m.a.id, userId: String(userId) } });
  } else {
    const member = await db.membership.findFirst({ where: { tenantId: m.a.tenantId, userId: String(userId), status: accessStatusWhere() }, select: { userId: true, status: true } });
    if (!member) return fail(m.t("club.gv.err.gone"));
    const canVote = typeof input.canVote === "boolean" ? input.canVote : undefined;
    await db.assemblyAttendee.upsert({
      where: { assemblyId_userId: { assemblyId: m.a.id, userId: member.userId } },
      create: { assemblyId: m.a.id, userId: member.userId, state: input.state, canVote: canVote ?? parseVotingStatuses(m.a.votingStatuses).includes(member.status) },
      update: { state: input.state, ...(canVote === undefined ? {} : { canVote }) },
    });
  }
  refresh(m.a.eventId);
  return ok();
}

/** Wer sich beim Anlass abgemeldet hat, gilt als entschuldigt (überschreibt nichts Erfasstes). */
export async function excuseDeclinedAction(assemblyId: string): Promise<ActionResult> {
  const m = await managed(assemblyId, { edit: true });
  if (m.error) return m.error;
  const declined = (await db.eventRsvp.findMany({ where: { eventId: m.a.eventId, status: "NO" }, select: { userId: true } })).map((x) => x.userId);
  const members = await db.membership.findMany({ where: { tenantId: m.a.tenantId, userId: { in: declined }, status: accessStatusWhere() }, select: { userId: true, status: true } });
  const voting = parseVotingStatuses(m.a.votingStatuses);
  const r = await db.assemblyAttendee.createMany({ data: members.map((x) => ({ assemblyId: m.a.id, userId: x.userId, state: "EXCUSED", canVote: voting.includes(x.status) })), skipDuplicates: true });
  refresh(m.a.eventId);
  return ok(undefined, m.t(`club.gv.excused.${r.count === 1 ? "one" : "other"}`, { n: r.count }));
}

export async function addGuestAction(assemblyId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const m = await managed(assemblyId, { edit: true });
  if (m.error) return m.error;
  const name = String(fd.get("name") ?? "").trim().slice(0, 190);
  if (name.length < 2) return fail(m.t("club.gv.err.name"), { name: m.t("club.gv.err.name") });
  if ((await db.assemblyAttendee.count({ where: { assemblyId: m.a.id, userId: null } })) >= 200) return fail(m.t("club.gv.err.many", { n: 200 }));
  await db.assemblyAttendee.create({ data: { assemblyId: m.a.id, guestName: name, state: "PRESENT", canVote: false } });
  refresh(m.a.eventId);
  return ok(undefined, m.t("club.gv.guestAdded", { name }));
}

export async function removeGuestAction(assemblyId: string, attendeeId: string): Promise<ActionResult> {
  const m = await managed(assemblyId, { edit: true });
  if (m.error) return m.error;
  await db.assemblyAttendee.deleteMany({ where: { id: String(attendeeId), assemblyId: m.a.id, userId: null } });
  refresh(m.a.eventId);
  return ok();
}

/** Traktanden oder Protokoll für Mitglieder freigeben bzw. zurückziehen. */
export async function publishAction(assemblyId: string, what: "agenda" | "minutes", on: boolean, tell: boolean): Promise<ActionResult> {
  const m = await managed(assemblyId);
  if (m.error) return m.error;
  const { ctx, a, t } = m;
  if (what !== "agenda" && what !== "minutes") return fail(t("club.gv.err.gone"));
  if (on && !(await db.assemblyItem.count({ where: { assemblyId: a.id } }))) return fail(t("club.gv.err.noItems"));
  const at = on ? new Date() : null;
  // Atomar umschalten: Ein Doppelklick verschickt die Nachricht nicht zweimal.
  const field = what === "agenda" ? "agendaPublishedAt" : "minutesPublishedAt";
  const changed = await db.assembly.updateMany({ where: { id: a.id, [field]: on ? null : { not: null } }, data: { [field]: at } });
  if (changed.count) {
    if (on && tell) {
      const members = await db.membership.findMany({ where: { tenantId: ctx.tenant.id, status: accessStatusWhere(), user: { deletedAt: null } }, select: { userId: true } });
      const vars = (l: Locale) => ({ title: a.event.title, when: `${longDateL(a.event.startsAt, l)}, ${whenLabelL(a.event, l)}` });
      const key = `club.gv.notify.${what}`;
      await notify({
        tenantId: ctx.tenant.id, userIds: members.map((x) => x.userId).filter((id) => id !== ctx.user.id), topic: "events", title: getT("de")(key, vars("de")), body: vars("de").when,
        url: `/events/${a.eventId}/assembly`, tag: `assembly:${a.id}:${what}`, i18n: { title: key, body: "club.gv.notify.body", localeVars: vars },
      });
    }
    await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: `assembly.${what}.${on ? "publish" : "withdraw"}`, entity: "Assembly", entityId: a.id, detail: a.event.title });
  }
  refresh(a.eventId);
  return ok(undefined, t(`club.gv.${what}.${on ? "published" : "withdrawn"}`));
}
