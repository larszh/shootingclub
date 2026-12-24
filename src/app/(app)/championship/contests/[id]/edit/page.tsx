import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requireChampionshipAdmin } from "@/modules/championship/guard";
import { listSelectablePrograms } from "@/modules/championship/queries";
import { getContest } from "@/modules/contests/queries";
import { ContestForm } from "@/modules/contests/ui/contest-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.contest.edit") };
}

export default async function EditContestPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireChampionshipAdmin();
  const c = await getContest(ctx.tenant.id, (await params).id);
  if (!c) notFound();
  const [programs, locale] = await Promise.all([listSelectablePrograms(ctx.tenant.id, [c.programId]), getRequestLocale()]);
  const t = getT(locale);
  return (
    <div>
      <PageHeader title={t("club.contest.edit")} subtitle={c.name} back={{ href: `/championship/contests/${c.id}`, label: c.name }} />
      <ContestForm programs={programs} initial={{ ...c, rulesText: c.rulesText ?? "", datesLocked: c.duels.length > 0 }} />
    </div>
  );
}
