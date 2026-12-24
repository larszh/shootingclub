import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getT, type Locale } from "@/lib/i18n";
import { notify } from "@/lib/notify";
import { zurichParts } from "@/lib/time";
import { isEventsModuleEnabled } from "@/modules/events/queries";
import { deadlineLabelL } from "@/modules/events/ui/i18n";
import { audienceUserIds } from "./queries";

const REMINDER_ACTION = "poll.reminder";

type PollRow = { id: string; tenantId: string; title: string; closesAt: Date | null; audience: string };

/** Einladung (neue Umfrage) oder Erinnerung an alle, die noch nicht abgestimmt haben. */
export async function notifyPoll(poll: PollRow, kind: "new" | "remind", exceptUserId?: string): Promise<number> {
  const [eligible, votes] = await Promise.all([
    audienceUserIds(poll.tenantId, poll.audience),
    db.pollVote.findMany({ where: { pollId: poll.id }, distinct: ["userId"], select: { userId: true } }),
  ]);
  const done = new Set(votes.map((v) => v.userId));
  const userIds = eligible.filter((u) => !done.has(u) && u !== exceptUserId);
  if (!userIds.length) return 0;
  const body = `club.poll.notify.${kind}.${poll.closesAt ? "until" : "open"}`;
  const vars = (locale: Locale) => ({ title: poll.title, deadline: poll.closesAt ? deadlineLabelL(poll.closesAt, locale) : "" });
  const t = getT("de");
  await notify({
    tenantId: poll.tenantId, userIds, topic: "events",
    title: t(`club.poll.notify.${kind}.title`, vars("de")), body: t(body, vars("de")),
    url: `/events/polls/${poll.id}`, tag: `poll:${poll.id}`,
    i18n: { title: `club.poll.notify.${kind}.title`, body, localeVars: vars },
  });
  return userIds.length;
}

/** Hintergrundjob (stündlich, 8–20 Uhr): 24 h vor dem Ende einmal alle erinnern, deren Stimme fehlt. */
export async function runPollReminders(now: Date = new Date()): Promise<number> {
  const hour = Number(zurichParts(now).timeStr.slice(0, 2));
  if (hour < 8 || hour >= 20) return 0;
  const polls = await db.poll.findMany({
    where: {
      closedAt: null, closesAt: { gt: now, lte: new Date(now.getTime() + 86_400_000) },
      // Kurze Umfragen (unter einem Tag alt) nicht gleich wieder erinnern
      createdAt: { lt: new Date(now.getTime() - 86_400_000) }, tenant: { deletedAt: null },
    },
    select: { id: true, tenantId: true, title: true, closesAt: true, audience: true },
  });
  let sent = 0;
  for (const p of polls) {
    const key = `${p.id}:${p.closesAt!.toISOString().slice(0, 16)}`;
    if (await db.auditLog.findFirst({ where: { tenantId: p.tenantId, action: REMINDER_ACTION, entityId: key }, select: { id: true } })) continue;
    if (!(await isEventsModuleEnabled(p.tenantId))) continue;
    // Zuerst merken, dann senden: lieber einmal zu wenig als jede Stunde nochmals
    await audit({ tenantId: p.tenantId, action: REMINDER_ACTION, entity: "Poll", entityId: key });
    sent += await notifyPoll(p, "remind");
  }
  return sent;
}
