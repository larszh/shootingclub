import "server-only";
import { db } from "@/lib/db";
import { accessStatusWhere } from "@/lib/membership-access";
import type { AppContext, ActiveTenant } from "@/lib/tenant";
import { audienceRoles, canSeeResults, isPollClosed, leaders, tally, type VoteValue } from "./types";

type Ctx = AppContext & { tenant: ActiveTenant };

/** Zielgruppen, die für diese Person sichtbar sind. Super-Admins ohne Mitgliedschaft sehen alles, stimmen aber nicht ab. */
function visibleAudiences(ctx: Ctx): string[] {
  if (ctx.user.isSuperAdmin) return ["MEMBER", "TRAINER", "ADMIN"];
  return ["MEMBER", "TRAINER", "ADMIN"].filter((a) => (audienceRoles(a) as string[]).includes(ctx.tenant.role ?? ""));
}
export const canVoteIn = (ctx: Ctx, audience: string) => !!ctx.tenant.role && (audienceRoles(audience) as string[]).includes(ctx.tenant.role);

export async function listPolls(ctx: Ctx, now: Date = new Date()) {
  const rows = await db.poll.findMany({
    where: { tenantId: ctx.tenant.id, audience: { in: visibleAudiences(ctx) } },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true, title: true, kind: true, anonymous: true, audience: true, closesAt: true, closedAt: true, createdAt: true,
      _count: { select: { options: true } },
      votes: { where: { userId: ctx.user.id }, select: { id: true }, take: 1 },
    },
  });
  const voters = await countVoters(rows.map((r) => r.id));
  const list = rows.map((r) => ({
    id: r.id, title: r.title, kind: r.kind, audience: r.audience, closesAt: r.closesAt, closedAt: r.closedAt, options: r._count.options,
    closed: isPollClosed(r, now), voted: r.votes.length > 0, canVote: canVoteIn(ctx, r.audience), voters: voters.get(r.id) ?? 0,
  }));
  return { open: list.filter((p) => !p.closed), closed: list.filter((p) => p.closed) };
}
export type PollListItem = Awaited<ReturnType<typeof listPolls>>["open"][number];

async function countVoters(pollIds: string[]): Promise<Map<string, number>> {
  if (!pollIds.length) return new Map();
  const rows = await db.pollVote.groupBy({ by: ["pollId", "userId"], where: { pollId: { in: pollIds } } });
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.pollId, (map.get(r.pollId) ?? 0) + 1);
  return map;
}

/** Offene Umfragen, bei denen die eigene Stimme noch fehlt (Startseite, Hinweis auf /events). */
export async function openPollsToAnswer(ctx: Ctx, limit = 3, now: Date = new Date()) {
  if (!ctx.tenant.role) return [];
  return db.poll.findMany({
    where: {
      tenantId: ctx.tenant.id, closedAt: null, OR: [{ closesAt: null }, { closesAt: { gt: now } }],
      audience: { in: ["MEMBER", "TRAINER", "ADMIN"].filter((a) => canVoteIn(ctx, a)) }, votes: { none: { userId: ctx.user.id } },
    },
    orderBy: [{ closesAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
    take: limit,
    select: { id: true, title: true, kind: true, closesAt: true },
  });
}

/** Personen, die mitmachen dürfen (für «x von y»). */
export async function audienceUserIds(tenantId: string, audience: string): Promise<string[]> {
  const rows = await db.membership.findMany({
    where: { tenantId, role: { in: audienceRoles(audience) }, status: accessStatusWhere(), user: { deletedAt: null } },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
}

export async function getPoll(ctx: Ctx, id: string, now: Date = new Date()) {
  const p = await db.poll.findFirst({
    where: { id: String(id), tenantId: ctx.tenant.id, audience: { in: visibleAudiences(ctx) } },
    include: {
      createdBy: { select: { name: true } },
      options: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }], include: { votes: { orderBy: { createdAt: "asc" }, select: { userId: true, value: true, user: { select: { name: true } } } } } },
    },
  });
  if (!p) return null;
  const manager = ctx.can("events.manage");
  const closed = isPollClosed(p, now);
  const mine = new Map<string, VoteValue>();
  const voterIds = new Set<string>();
  for (const o of p.options) for (const v of o.votes) {
    voterIds.add(v.userId);
    if (v.userId === ctx.user.id) mine.set(o.id, v.value as VoteValue);
  }
  const showResults = canSeeResults(p.results, { voted: mine.size > 0, closed, manager });
  const options = p.options.map((o) => ({
    id: o.id, label: o.label, startsAt: o.startsAt, allDay: o.allDay,
    tally: showResults ? tally(o.votes) : { yes: 0, maybe: 0, no: 0, score: 0 },
    // Namen verlassen den Server nur bei offenen (nicht anonymen) Umfragen
    names: showResults && !p.anonymous ? { yes: o.votes.filter((v) => v.value === "YES").map((v) => v.user.name), maybe: o.votes.filter((v) => v.value === "MAYBE").map((v) => v.user.name) } : null,
    hasVotes: o.votes.length > 0,
  }));
  const eligible = await audienceUserIds(ctx.tenant.id, p.audience);
  return {
    id: p.id, title: p.title, description: p.description, kind: p.kind, multiple: p.multiple, anonymous: p.anonymous, results: p.results, audience: p.audience,
    closesAt: p.closesAt, closedAt: p.closedAt, createdAt: p.createdAt, createdByName: p.createdBy?.name ?? null,
    closed, manager, canVote: canVoteIn(ctx, p.audience) && !closed, voted: mine.size > 0, mine: Object.fromEntries(mine),
    showResults, options, leaderIds: [...leaders(options, p.kind)], voters: voterIds.size, eligible: eligible.length,
    /** Fehlende Stimmen sehen nur Verantwortliche; bei anonymen Umfragen nur als Zahl. */
    missing: eligible.filter((u) => !voterIds.has(u)).length,
  };
}
export type PollDetail = NonNullable<Awaited<ReturnType<typeof getPoll>>>;
