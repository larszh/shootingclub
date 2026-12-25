import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ClipboardList, Eye, FileText, Printer } from "lucide-react";
import { Alert, Card, LinkTabs, PageHeader, SectionTitle } from "@/components/ui";
import { formatDate, getRequestLocale, getT } from "@/lib/i18n";
import { requireModule } from "@/lib/tenant";
import { getAssemblyByEvent, listAssemblyPeople } from "@/modules/assembly/queries";
import { asKind, asMajority, asResult, attendanceTotals, parseVotingStatuses } from "@/modules/assembly/rules";
import { AgendaEditor } from "@/modules/assembly/ui/agenda-editor";
import { Attendance } from "@/modules/assembly/ui/attendance";
import { HeadEditor, MinutesItemEditor } from "@/modules/assembly/ui/minutes-editor";
import { PublishCard } from "@/modules/assembly/ui/publish";
import { MEMBER_STATUSES } from "@/modules/members/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.gv.title") };
}

/** Versammlung vorbereiten und führen: Traktanden, Präsenz, Protokoll. */
export default async function ManageAssemblyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireModule("events");
  const { id } = await params;
  if (!ctx.can("events.manage")) redirect(`/events/${id.slice(0, 64)}/assembly`);
  const a = await getAssemblyByEvent(ctx.tenant.id, id.slice(0, 64));
  if (!a) notFound();
  const sp = await searchParams;
  const tab = sp.tab === "people" || sp.tab === "minutes" ? sp.tab : "agenda";
  const locale = await getRequestLocale();
  const t = getT(locale);
  const locked = !!a.minutesPublishedAt;
  const totals = attendanceTotals(a.attendees);
  const base = `/events/${a.eventId}/assembly`;
  const prints = tab === "agenda" ? [["agenda", ClipboardList]] as const : tab === "people" ? [["list", ClipboardList]] as const : [["minutes", FileText]] as const;
  return (
    <div>
      <PageHeader title={t("club.gv.title")} subtitle={`${a.event.title}, ${formatDate(a.event.startsAt, locale)}`} back={{ href: `/events/${a.eventId}`, label: t("club.gv.backEvent") }} />
      <LinkTabs className="mb-4" active={tab} locale={locale} items={[
        { value: "agenda", href: `${base}/manage`, label: t("club.gv.tab.agenda") },
        { value: "people", href: `${base}/manage?tab=people`, label: t("club.gv.tab.people") },
        { value: "minutes", href: `${base}/manage?tab=minutes`, label: t("club.gv.tab.minutesShort") },
      ]} />
      {locked ? <Alert tone="info" className="mb-4">{t("club.gv.lockedInfo")}</Alert> : null}

      {tab === "agenda" ? (
        <>
          <AgendaEditor assemblyId={a.id} locked={locked} items={a.items.map((i) => ({ id: i.id, kind: asKind(i.kind), title: i.title, description: i.description, majority: asMajority(i.majority), hasMinutes: !!i.minutes || !!i.result }))} />
          <PublishCard assemblyId={a.id} what="agenda" since={a.agendaPublishedAt ? formatDate(a.agendaPublishedAt, locale) : null} />
        </>
      ) : tab === "people" ? (
        <Attendance assemblyId={a.id} locked={locked} people={await listAssemblyPeople(a)} guests={a.attendees.filter((x) => !x.userId).map((x) => ({ id: x.id, name: x.guestName ?? "" }))}
          statuses={MEMBER_STATUSES.filter((s) => s !== "LEFT").map((s) => ({ value: s, label: t(`members.status.${s}`) }))} voting={parseVotingStatuses(a.votingStatuses)} />
      ) : locked ? (
        <p className="text-sm text-ink-2"><Link href={base} className="inline-flex min-h-11 items-center gap-1.5 font-medium underline underline-offset-2"><Eye className="h-4 w-4" aria-hidden /> {t("club.gv.readMinutes")}</Link></p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-ink-2">{t("club.gv.autosave")}</p>
          <HeadEditor assemblyId={a.id} head={{ chair: a.chair ?? "", secretary: a.secretary ?? "", counters: a.counters ?? "" }} />
          {a.items.map((i, n) => (
            <MinutesItemEditor key={i.id} assemblyId={a.id} voters={totals.voters} item={{
              id: i.id, nr: n + 1, kind: asKind(i.kind), title: i.title, description: i.description, majority: asMajority(i.majority), minutes: i.minutes,
              yes: i.yes, no: i.no, abstain: i.abstain, presentCount: i.presentCount, result: asResult(i.result),
            }} />
          ))}
          {a.items.length ? null : <Card className="p-4 text-sm text-ink-2">{t("club.gv.noItems")}</Card>}
        </div>
      )}
      {tab === "minutes" ? <PublishCard assemblyId={a.id} what="minutes" since={a.minutesPublishedAt ? formatDate(a.minutesPublishedAt, locale) : null} /> : null}

      <SectionTitle>{t("club.gv.print")}</SectionTitle>
      <Card className="divide-y divide-line overflow-hidden">
        {prints.map(([doc, Icon]) => (
          <a key={doc} href={`${base}/print?doc=${doc}`} target="_blank" rel="noopener" className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
            <Icon className="h-5 w-5 shrink-0 text-ink-2" aria-hidden />
            <span className="min-w-0 flex-1"><span className="block font-medium">{t(`club.gv.print.${doc}`)}</span><span className="block text-xs text-ink-3">{t(`club.gv.print.${doc}Hint`)}</span></span>
            <Printer className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />
          </a>
        ))}
      </Card>
    </div>
  );
}
