import Link from "next/link";
import { BarChart3, CalendarRange, ChevronRight } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { getRequestLocale, getT, type Locale } from "@/lib/i18n";
import type { ActiveTenant, AppContext } from "@/lib/tenant";
import { deadlineLabelL } from "@/modules/events/ui/i18n";
import { openPollsToAnswer, type PollListItem } from "../queries";

export function PollRow({ p, locale }: { p: PollListItem; locale: Locale }) {
  const t = getT(locale);
  const Icon = p.kind === "DATE" ? CalendarRange : BarChart3;
  return (
    <Link href={`/events/polls/${p.id}`} className="press block rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      <Card className="flex items-center gap-3 p-4 transition-colors hover:border-ink/30">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-2"><Icon className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="break-words font-medium leading-snug">{p.title}</p>
          <p className="mt-0.5 text-xs text-ink-3">
            {t(`club.poll.votes.${p.voters === 1 ? "one" : "other"}`, { n: p.voters })}
            {p.closed ? ` · ${t("club.poll.closed")}` : p.closesAt ? ` · ${t("club.poll.until", { deadline: deadlineLabelL(p.closesAt, locale) })}` : ""}
            {p.audience !== "MEMBER" ? ` · ${t(`club.poll.audience.${p.audience}`)}` : ""}
          </p>
        </div>
        {!p.closed && p.canVote ? <Badge tone={p.voted ? "ok" : "accent"}>{t(p.voted ? "club.poll.badge.voted" : "club.poll.badge.open")}</Badge> : null}
        <ChevronRight className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />
      </Card>
    </Link>
  );
}

/** Umfragen, bei denen die eigene Stimme fehlt. Rendert nichts, wenn alles beantwortet ist. */
export async function OpenPollsCard({ ctx }: { ctx: AppContext & { tenant: ActiveTenant } }) {
  if (!ctx.hasModule("events")) return null;
  const [polls, locale] = await Promise.all([openPollsToAnswer(ctx), getRequestLocale()]);
  if (!polls.length) return null;
  const t = getT(locale);
  return (
    <Card className="animate-rise mt-4 divide-y divide-line overflow-hidden">
      {polls.map((p) => (
        <Link key={p.id} href={`/events/polls/${p.id}`} className="press flex min-h-16 items-center gap-3 p-4 hover:bg-surface-2/60">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">{p.kind === "DATE" ? <CalendarRange className="h-5 w-5" aria-hidden /> : <BarChart3 className="h-5 w-5" aria-hidden />}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-ink-3">{t("club.poll.home")}{p.closesAt ? ` · ${t("club.poll.until", { deadline: deadlineLabelL(p.closesAt, locale) })}` : ""}</span>
            <span className="block truncate font-medium">{p.title}</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />
        </Link>
      ))}
    </Card>
  );
}
