import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requireEventsPermission } from "@/modules/events/queries";
import { PollForm } from "@/modules/polls/ui/poll-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.poll.new") };
}

export default async function NewPollPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  await requireEventsPermission("events.manage");
  const [sp, locale] = await Promise.all([searchParams, getRequestLocale()]);
  const t = getT(locale);
  return (
    <div>
      <PageHeader title={t("club.poll.new")} subtitle={t("club.poll.newSub")} back={{ href: "/events/polls", label: t("club.poll.title") }} />
      <PollForm initial={{ title: "", description: "", kind: sp.kind === "DATE" ? "DATE" : "CHOICE", results: "ALWAYS", audience: "MEMBER", closesDate: "", closesTime: "", existing: [] }} />
    </div>
  );
}
