import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requireChampionshipAdmin } from "@/modules/championship/guard";
import { getContest, selectableMembers } from "@/modules/contests/queries";
import { CupEditor, RoundDates } from "@/modules/contests/ui/cup-editor";
import { TeamEditor } from "@/modules/contests/ui/team-editor";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.contest.entriesTitle") };
}

export default async function ContestSetupPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireChampionshipAdmin();
  const c = await getContest(ctx.tenant.id, (await params).id);
  if (!c) notFound();
  const keep = [...c.teams.flatMap((x) => x.members), ...c.entries.flatMap((e) => (e.userId ? [{ userId: e.userId, name: e.name }] : []))];
  const [members, locale] = await Promise.all([selectableMembers(ctx.tenant.id, keep), getRequestLocale()]);
  const t = getT(locale);
  const team = c.kind === "TEAM";
  return (
    <div>
      <PageHeader title={t(team ? "club.contest.teams" : "club.contest.entriesTitle")} subtitle={c.name} back={{ href: `/championship/contests/${c.id}`, label: c.name }} />
      {team ? (
        <TeamEditor contestId={c.id} members={members} initial={c.teams.map((x) => ({ name: x.name, userIds: x.members.map((m) => m.userId) }))} />
      ) : (
        <>
          <CupEditor contestId={c.id} members={members} initial={c.entries.flatMap((e) => (e.userId ? [e.userId] : []))} guests={c.entries.filter((e) => e.guest).map((e) => e.name)} drawn={c.duels.length > 0} />
          {c.rounds.length ? <RoundDates key={JSON.stringify(c.rounds)} contestId={c.id} rounds={c.rounds} /> : null}
        </>
      )}
    </div>
  );
}
