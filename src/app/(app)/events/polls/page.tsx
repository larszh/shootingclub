import type { Metadata } from "next";
import { BarChart3, Plus } from "lucide-react";
import { EmptyState, LinkButton, PageHeader, SectionTitle } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requireModule } from "@/lib/tenant";
import { listPolls } from "@/modules/polls/queries";
import { PollRow } from "@/modules/polls/ui/cards";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.poll.title") };
}

export default async function PollsPage() {
  const ctx = await requireModule("events");
  const [{ open, closed }, locale] = await Promise.all([listPolls(ctx), getRequestLocale()]);
  const t = getT(locale);
  const manage = ctx.can("events.manage");
  const create = manage ? <LinkButton href="/events/polls/new" size="sm"><Plus className="h-4 w-4" aria-hidden /> {t("club.poll.new")}</LinkButton> : null;
  return (
    <div>
      <PageHeader title={t("club.poll.title")} subtitle={t("club.poll.sub")} back={{ href: "/events", label: t("money.events.title") }} action={open.length || closed.length ? create : null} />
      {open.length ? <div className="stagger space-y-2.5">{open.map((p) => <PollRow key={p.id} p={p} locale={locale} />)}</div> : (
        <EmptyState icon={<BarChart3 className="h-5 w-5" />} title={t("club.poll.empty")} text={t(manage ? "club.poll.emptyManage" : "club.poll.emptyMember")} action={closed.length ? null : create} />
      )}
      {closed.length ? (
        <>
          <SectionTitle>{t("club.poll.closedTitle")}</SectionTitle>
          <div className="space-y-2.5">{closed.map((p) => <PollRow key={p.id} p={p} locale={locale} />)}</div>
        </>
      ) : null}
    </div>
  );
}
