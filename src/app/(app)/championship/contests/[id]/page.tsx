import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Swords, Trophy, Users } from "lucide-react";
import { Alert, Badge, Card, EmptyState, LinkButton, PageHeader, SectionTitle } from "@/components/ui";
import { cn } from "@/lib/utils";
import { getRequestLocale, getT, type TFunction } from "@/lib/i18n";
import { todayZurich } from "@/lib/time";
import { canManageChampionship, requireChampionship } from "@/modules/championship/guard";
import { chDay } from "@/modules/championship/queries";
import { formatPoints } from "@/modules/championship/types";
import { isThirdPlaceDuel, nextDuel, type DuelSide, type ResolvedDuel } from "@/modules/contests/bracket";
import { getContest, loadBracket, loadTeamRanking, type ContestView } from "@/modules/contests/queries";
import { DuelEditor } from "@/modules/contests/ui/duel-editor";
import { duelKey } from "@/modules/contests/ui/labels";
import { ContestManage } from "@/modules/contests/ui/manage";
import { RichText } from "@/modules/events/ui/bits";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.contest.title") };
}

export default async function ContestPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireChampionship();
  const manage = canManageChampionship(ctx);
  const c = await getContest(ctx.tenant.id, (await params).id);
  if (!c || (!c.isPublished && !manage)) notFound();
  const t = getT(await getRequestLocale());
  return (
    <div>
      <PageHeader title={c.name} subtitle={`${c.programName} · ${chDay(c.startsOn)} – ${chDay(c.endsOn)}`} back={{ href: "/championship/contests", label: t("club.contest.title") }} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Badge>{t(`club.contest.kind.${c.kind}`)}</Badge>
        <Badge>{t(`club.contest.pick.${c.pick === "FIRST" ? "FIRST" : "BEST"}`)}</Badge>
        {c.kind === "TEAM" && c.countBest ? <Badge>{t("club.contest.countBestBadge", { n: c.countBest })}</Badge> : null}
        {c.officialOnly ? <Badge>{t("club.contest.f.official")}</Badge> : null}
        {c.isPublished ? null : <Badge tone="warn">{t("club.contest.hidden")}</Badge>}
      </div>
      {c.kind === "TEAM" ? <Teams tenantId={ctx.tenant.id} userId={ctx.user.id} c={c} manage={manage} t={t} /> : <Cup tenantId={ctx.tenant.id} userId={ctx.user.id} c={c} manage={manage} t={t} />}
      {c.rulesText ? <><SectionTitle>{t("club.contest.f.rules")}</SectionTitle><Card className="p-4"><RichText text={c.rulesText} className="text-sm leading-relaxed text-ink-2" /></Card></> : null}
      {manage ? <><SectionTitle>{t("money.common.manage")}</SectionTitle><ContestManage id={c.id} name={c.name} kind={c.kind} published={c.isPublished} /></> : null}
    </div>
  );
}

type Props = { tenantId: string; userId: string; c: ContestView; manage: boolean; t: TFunction };

async function Teams({ tenantId, userId, c, manage, t }: Props) {
  if (!c.teams.length) return <EmptyState icon={<Users className="h-5 w-5" />} title={t("club.contest.noTeams")} action={manage ? <LinkButton href={`/championship/contests/${c.id}/setup`}>{t("club.contest.teams")}</LinkButton> : null} />;
  const teams = await loadTeamRanking(tenantId, c);
  return (
    <div className="stagger space-y-2.5">
      {teams.map((x) => (
        <Card key={x.id} className={cn("p-4", x.members.some((m) => m.userId === userId) && "border-accent")}>
          <div className="flex items-center gap-3">
            <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-semibold tabular-nums", x.rank === 1 ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink-2")}>{x.rank ?? "–"}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{x.name}</p>
              <p className="text-xs text-ink-3">{t("club.contest.shot", { n: x.shot, total: x.members.length })}</p>
            </div>
            <p className="text-lg font-semibold tabular-nums">{x.shot ? formatPoints(x.total) : "–"}</p>
          </div>
          {x.members.length ? (
            <ul className="mt-3 divide-y divide-line border-t border-line text-sm">
              {x.members.map((m) => (
                <li key={m.userId} className={cn("flex items-center justify-between gap-3 py-1.5", m.counted || m.score === null ? "" : "text-ink-3")}>
                  <span className="min-w-0 truncate">{m.name}</span>
                  <span className="shrink-0 tabular-nums">{m.score === null ? "–" : <>{formatPoints(m.score)}{m.counted ? "" : ` (${t("club.contest.notCounted")})`}</>}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ))}
    </div>
  );
}

async function Cup({ tenantId, userId, c, manage, t }: Props) {
  const today = todayZurich();
  const bracket = await loadBracket(tenantId, c, today);
  if (!bracket) return <EmptyState icon={<Swords className="h-5 w-5" />} title={t("club.contest.notDrawn")} text={t(manage ? "club.contest.notDrawnManage" : "club.contest.notDrawnMember")} action={manage ? <LinkButton href={`/championship/contests/${c.id}/setup`}>{t("club.contest.entriesTitle")}</LinkButton> : null} />;
  const names = new Map(c.entries.map((e) => [e.id, e.name]));
  const nameOf = (s: DuelSide | null) => (s ? (names.get(s.entryId) ?? "–") : t("club.contest.openSlot"));
  const me = c.entries.find((e) => e.userId === userId);
  const mine = me ? nextDuel(bracket.rounds, me.id) : null;
  const myWindow = mine ? c.rounds.find((r) => r.round === mine.round) : null;
  const total = bracket.rounds.length;
  const label = (d: { round: number; position: number }) => t(duelKey(d, total), { n: d.round });
  const { first, second, third } = bracket.podium;
  // Das Duell um Platz 3 steht im selben Zeitraum wie der Final, aber unter eigenem Titel
  const sections = bracket.rounds.flatMap((duels) => {
    const extra = duels.filter((d) => isThirdPlaceDuel(d, total));
    return [duels.filter((d) => !extra.includes(d)), ...(extra.length ? [extra] : [])];
  });
  const needs = manage ? bracket.rounds.flat().filter((d) => d.state === "tie" || d.state === "missing").length : 0;
  return (
    <>
      {first || third ? (
        <Card className="animate-pop mb-4 flex items-center gap-3 border-accent bg-accent-soft p-4">
          <Trophy className="h-8 w-8 shrink-0 text-accent" aria-hidden />
          <div className="min-w-0">
            {first ? <><p className="text-sm text-ink-2">{t("club.contest.champion")}</p><p className="truncate text-lg font-semibold">{names.get(first) ?? "–"}</p></> : null}
            {second ? <p className="truncate text-sm text-ink-2">{t("club.contest.place", { n: 2, name: names.get(second) ?? "–" })}</p> : null}
            {third ? <p className="truncate text-sm text-ink-2">{t("club.contest.place", { n: 3, name: names.get(third) ?? "–" })}</p> : null}
          </div>
        </Card>
      ) : null}
      {mine && myWindow && me ? (
        <Card className="mb-4 p-4">
          <p className="text-xs text-ink-3">{t("club.contest.yourDuel")} · {label(mine)}</p>
          <p className="mt-0.5 font-medium">{t("club.contest.against", { name: nameOf(mine.a?.entryId === me.id ? mine.b : mine.a) })}</p>
          <p className="text-sm text-ink-2">{t(myWindow.from > today ? "club.contest.windowLater" : "club.contest.window", { from: chDay(myWindow.from), to: chDay(myWindow.to) })}</p>
          {myWindow.from <= today && myWindow.to >= today ? <LinkButton href={`/scores/matches/new?programId=${c.programId}`} className="mt-3 w-full">{t("club.contest.shootNow")}</LinkButton> : null}
        </Card>
      ) : null}
      {needs ? <Alert tone="warn" className="mb-4">{t(`club.contest.needs.${needs === 1 ? "one" : "other"}`, { n: needs })}</Alert> : null}
      {sections.map((duels) => {
        const head = duels[0]!;
        const w = c.rounds.find((r) => r.round === head.round);
        return (
          <section key={`${head.round}:${head.position}`} className="mt-6">
            <SectionTitle>{label(head)}{w ? <span className="ml-2 text-xs font-normal text-ink-3">{chDay(w.from)} – {chDay(w.to)}</span> : null}</SectionTitle>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {duels.map((d) => <Duel key={d.position} d={d} />)}
            </div>
          </section>
        );
      })}
      <p className="mt-4 text-xs text-ink-3">{t("club.contest.autoNote")} <Link href="/help" className="underline underline-offset-2">{t("club.contest.help")}</Link></p>
    </>
  );

  function Duel({ d }: { d: ResolvedDuel }) {
    const row = (s: DuelSide | null, side: "A" | "B") => (
      <div className={cn("flex min-h-9 items-center gap-2", d.winner && d.winner !== side && "text-ink-3", s && s.entryId === me?.id && "font-semibold")}>
        <span className="min-w-0 flex-1 truncate">{d.state === "bye" && !s ? t("club.contest.bye") : nameOf(s)}</span>
        {d.winner === side && d.state !== "bye" ? <Check className="h-4 w-4 shrink-0 text-ok" role="img" aria-label={t("club.contest.winner")} /> : null}
        <span className="w-14 shrink-0 text-right tabular-nums">{s && s.score !== null ? formatPoints(s.score) : d.state === "bye" ? "" : "–"}</span>
      </div>
    );
    return (
      <Card className="p-3 text-[15px]">
        {row(d.a, "A")}
        <div className="border-t border-line" />
        {row(d.b, "B")}
        {d.state === "tie" || d.state === "missing" ? <p className="mt-1 text-xs font-medium text-warn">{t(`club.contest.state.${d.state}`)}</p> : null}
        {d.decidedByHand ? <p className="mt-1 text-xs text-ink-3">{t("club.contest.byHand")}</p> : null}
        {manage && d.a && d.b ? (
          <DuelEditor key={`${d.a.entryId}:${d.b.entryId}:${d.a.score}:${d.b.score}:${d.winner}`} contestId={c.id} round={d.round} position={d.position} a={{ name: nameOf(d.a), score: d.a.score, manual: d.a.manual }} b={{ name: nameOf(d.b), score: d.b.score, manual: d.b.manual }} winner={d.decidedByHand ? d.winner : null} />
        ) : null}
      </Card>
    );
  }
}
