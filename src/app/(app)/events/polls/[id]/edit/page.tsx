import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import { zurichParts } from "@/lib/time";
import { requireEventsPermission } from "@/modules/events/queries";
import { getPoll } from "@/modules/polls/queries";
import { optionLabel } from "@/modules/polls/ui/labels";
import { PollForm } from "@/modules/polls/ui/poll-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.poll.edit") };
}

export default async function EditPollPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEventsPermission("events.manage");
  const [p, locale] = await Promise.all([params.then(({ id }) => getPoll(ctx, id)), getRequestLocale()]);
  if (!p) notFound();
  const t = getT(locale);
  const closes = p.closesAt ? zurichParts(p.closesAt) : null;
  return (
    <div>
      <PageHeader title={t("club.poll.edit")} subtitle={t("club.poll.editSub")} back={{ href: `/events/polls/${p.id}`, label: t("club.poll.title") }} />
      <PollForm initial={{ id: p.id, title: p.title, description: p.description ?? "", kind: p.kind === "DATE" ? "DATE" : "CHOICE", results: p.results, audience: p.audience, closesDate: closes?.dateStr ?? "", closesTime: closes?.timeStr ?? "", existing: p.options.map((o) => optionLabel(o, locale)) }} />
    </div>
  );
}
