import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Plus, Swords, Users } from "lucide-react";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import { canManageChampionship, requireChampionship } from "@/modules/championship/guard";
import { chDay } from "@/modules/championship/queries";
import { listContests } from "@/modules/contests/queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.contest.title") };
}

export default async function ContestsPage() {
  const ctx = await requireChampionship();
  const manage = canManageChampionship(ctx);
  const [list, locale] = await Promise.all([listContests(ctx.tenant.id, manage), getRequestLocale()]);
  const t = getT(locale);
  const create = manage ? <LinkButton href="/championship/contests/new"><Plus className="h-4 w-4" aria-hidden /> {t("club.contest.new")}</LinkButton> : null;
  return (
    <div>
      <PageHeader title={t("club.contest.title")} subtitle={t("club.contest.sub")} back={{ href: "/championship", label: t("shooting.champ.title") }} action={list.length ? create : null} />
      {list.length ? (
        <Card className="animate-rise divide-y divide-line overflow-hidden">
          {list.map((c) => (
            <Link key={c.id} href={`/championship/contests/${c.id}`} className="press flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-2">{c.kind === "CUP" ? <Swords className="h-5 w-5" aria-hidden /> : <Users className="h-5 w-5" aria-hidden />}</span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2"><span className="font-medium">{c.name}</span>{c.isPublished ? null : <Badge tone="warn">{t("club.contest.hidden")}</Badge>}</span>
                <span className="block text-xs text-ink-3">{t(`club.contest.kind.${c.kind}`)} · {chDay(c.startsOn)} – {chDay(c.endsOn)}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />
            </Link>
          ))}
        </Card>
      ) : <EmptyState icon={<Swords className="h-5 w-5" />} title={t("club.contest.empty")} text={t(manage ? "club.contest.emptyManage" : "club.contest.emptyMember")} action={create} />}
    </div>
  );
}
