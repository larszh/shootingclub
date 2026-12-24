import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, EyeOff, Trophy } from "lucide-react";
import { Alert, Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { cn } from "@/lib/utils";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requireModule } from "@/lib/tenant";
import { RichText } from "@/modules/events/ui/bits";
import { deadlineLabelL } from "@/modules/events/ui/i18n";
import { getPoll } from "@/modules/polls/queries";
import { optionLabel } from "@/modules/polls/ui/labels";
import { PollManageBar } from "@/modules/polls/ui/manage-bar";
import { VotePanel } from "@/modules/polls/ui/vote-panel";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.poll.single") };
}

export default async function PollPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireModule("events");
  const [p, locale] = await Promise.all([params.then(({ id }) => getPoll(ctx, id)), getRequestLocale()]);
  if (!p) notFound();
  const t = getT(locale);
  const isDate = p.kind === "DATE";
  const lead = new Set(p.leaderIds);
  const max = Math.max(1, p.voters);
  return (
    <div>
      <PageHeader title={p.title} back={{ href: "/events/polls", label: t("club.poll.title") }} />
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-ink-2">
        <Badge tone={p.closed ? "neutral" : "ok"}>{t(p.closed ? "club.poll.closed" : "club.poll.running")}</Badge>
        {!p.closed && p.closesAt ? <span>{t("club.poll.until", { deadline: deadlineLabelL(p.closesAt, locale) })}</span> : null}
        <span>{t("club.poll.turnout", { n: p.voters, total: p.eligible })}</span>
        {p.audience !== "MEMBER" ? <Badge tone="neutral">{t(`club.poll.audience.${p.audience}`)}</Badge> : null}
      </div>
      {p.description ? <RichText text={p.description} className="mb-4 text-[15px] leading-relaxed text-ink-2" /> : null}
      {p.anonymous ? <p className="mb-4 flex items-start gap-2 text-sm text-ink-3"><EyeOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t("club.poll.anonymousNote")}</p> : null}

      {p.canVote ? (
        <>
          <SectionTitle>{t(p.voted ? "club.poll.yourAnswer" : isDate ? "club.poll.askDate" : p.multiple ? "club.poll.askMultiple" : "club.poll.askOne")}</SectionTitle>
          <VotePanel key={JSON.stringify(p.mine)} pollId={p.id} kind={p.kind} multiple={p.multiple} mine={p.mine} options={p.options.map((o) => ({ id: o.id, label: optionLabel(o, locale) }))} />
        </>
      ) : null}

      <SectionTitle>{t("club.poll.result")}</SectionTitle>
      {p.showResults ? (
        <Card className="divide-y divide-line">
          {p.options.map((o) => {
            const best = lead.has(o.id);
            return (
              <div key={o.id} className="p-4">
                <div className="flex items-start gap-3">
                  <p className={cn("min-w-0 flex-1 break-words text-[15px] leading-snug", best && "font-semibold")}>
                    {best ? <Trophy className="mr-1.5 inline h-4 w-4 -translate-y-px text-warn" role="img" aria-label={t("club.poll.leading")} /> : null}{optionLabel(o, locale)}
                  </p>
                  <p className="shrink-0 text-sm tabular-nums text-ink-2">
                    {isDate ? t("club.poll.tally", { yes: o.tally.yes, maybe: o.tally.maybe, no: o.tally.no }) : `${o.tally.yes} · ${Math.round((o.tally.yes / max) * 100)} %`}
                  </p>
                </div>
                <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                  <span className="bg-ok" style={{ width: `${(o.tally.yes / max) * 100}%` }} />
                  <span className="bg-warn/70" style={{ width: `${(o.tally.maybe / max) * 100}%` }} />
                </div>
                {o.names?.yes.length ? <p className="mt-1.5 text-xs text-ink-3">{o.names.yes.join(", ")}</p> : null}
                {o.names?.maybe.length ? <p className="mt-0.5 text-xs text-ink-3">{t("club.poll.value.MAYBE")}: {o.names.maybe.join(", ")}</p> : null}
                {p.manager && isDate && o.startsAt ? (
                  <Link href={`/admin/events/new?poll=${p.id}&option=${o.id}`} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-accent underline-offset-2 hover:underline"><CalendarPlus className="h-4 w-4" aria-hidden /> {t("club.poll.toEvent")}</Link>
                ) : null}
              </div>
            );
          })}
        </Card>
      ) : (
        <Alert tone="info">{t(p.results === "AFTER_VOTE" ? "club.poll.hiddenVote" : "club.poll.hiddenClose")}</Alert>
      )}

      {p.manager ? (
        <>
          <SectionTitle>{t("money.common.manage")}</SectionTitle>
          <PollManageBar pollId={p.id} closed={p.closed} missing={p.missing} />
        </>
      ) : null}
      <p className="mt-6 text-xs text-ink-3">{p.createdByName ? t("club.poll.by", { name: p.createdByName }) : null}</p>
    </div>
  );
}
