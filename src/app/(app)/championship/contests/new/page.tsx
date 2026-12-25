import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import { addDays, todayZurich } from "@/lib/time";
import { requireChampionshipAdmin } from "@/modules/championship/guard";
import { listSelectablePrograms } from "@/modules/championship/queries";
import { ContestForm } from "@/modules/contests/ui/contest-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.contest.new") };
}

export default async function NewContestPage() {
  const ctx = await requireChampionshipAdmin();
  const [programs, locale] = await Promise.all([listSelectablePrograms(ctx.tenant.id), getRequestLocale()]);
  const t = getT(locale);
  const today = todayZurich();
  return (
    <div>
      <PageHeader title={t("club.contest.new")} back={{ href: "/championship/contests", label: t("club.contest.title") }} />
      <ContestForm programs={programs} initial={{ id: null, name: "", kind: "TEAM", programId: "", startsOn: today, endsOn: addDays(today, 60), pick: "BEST", officialOnly: false, countBest: null, thirdPlace: false, rulesText: "", datesLocked: false }} />
    </div>
  );
}
