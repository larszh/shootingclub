import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Pencil, Printer } from "lucide-react";
import { Alert, Card, LinkButton, PageHeader, SectionTitle, buttonClasses } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requireModule } from "@/lib/tenant";
import { longDateL, whenLabelL } from "@/modules/events/ui/i18n";
import { getAssemblyByEvent } from "@/modules/assembly/queries";
import { asKind, asResult, attendanceTotals } from "@/modules/assembly/rules";
import { ResultBadge } from "@/modules/assembly/ui/minutes-editor";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.gv.title") };
}

/** Lesen: Traktanden, nach der Versammlung das Protokoll. */
export default async function AssemblyPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireModule("events");
  const { id } = await params;
  const a = await getAssemblyByEvent(ctx.tenant.id, id.slice(0, 64));
  const manager = ctx.can("events.manage");
  if (!a || (!manager && !a.agendaPublishedAt && !a.minutesPublishedAt)) notFound();
  const locale = await getRequestLocale();
  const t = getT(locale);
  const minutes = !!a.minutesPublishedAt;
  const totals = attendanceTotals(a.attendees);
  return (
    <div>
      <PageHeader title={t(minutes ? "club.gv.tab.minutes" : "club.gv.tab.agenda")} subtitle={a.event.title} back={{ href: `/events/${a.eventId}`, label: t("club.gv.backEvent") }}
        action={manager ? <LinkButton href={`/events/${a.eventId}/assembly/manage`} variant="secondary"><Pencil className="h-4 w-4" aria-hidden /> {t("club.gv.editShort")}</LinkButton> : undefined} />
      {!minutes && !a.agendaPublishedAt ? <Alert tone="info" className="mb-4">{t("club.gv.draftOnly")}</Alert> : null}
      <Card className="p-4">
        <p className="font-medium">{longDateL(a.event.startsAt, locale)}</p>
        <p className="text-sm text-ink-2">{[whenLabelL(a.event, locale), a.event.location].filter(Boolean).join(" · ")}</p>
        {minutes ? (
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-line pt-3 text-sm">
            {([["chair", a.chair], ["secretary", a.secretary], ["counters", a.counters]] as const).map(([k, v]) => v ? <div key={k} className="contents"><dt className="text-ink-3">{t(`club.gv.${k}`)}</dt><dd className="min-w-0 break-words">{v}</dd></div> : null)}
            <dt className="text-ink-3">{t("club.gv.tab.people")}</dt><dd>{t("club.gv.presence", { present: totals.present, voters: totals.voters })}</dd>
          </dl>
        ) : null}
      </Card>
      <SectionTitle>{t("club.gv.tab.agenda")}</SectionTitle>
      <Card className="divide-y divide-line overflow-hidden">
        {a.items.map((i, n) => {
          const kind = asKind(i.kind);
          const result = asResult(i.result);
          return (
            <section key={i.id} className="flex gap-3 px-4 py-3">
              <span className="w-6 shrink-0 text-right font-medium tabular-nums text-ink-3">{n + 1}.</span>
              <div className="min-w-0 flex-1">
                <h3 className="break-words font-medium">{i.title}</h3>
                {i.description ? <p className="mt-1 whitespace-pre-line break-words text-sm text-ink-2">{i.description}</p> : null}
                {minutes && i.minutes ? <p className="mt-2 whitespace-pre-line break-words text-[15px]">{i.minutes}</p> : null}
                {minutes && kind !== "INFO" && (result || i.yes !== null) ? (
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-2">
                    {result ? <ResultBadge kind={kind} result={result} /> : null}
                    {i.yes !== null ? <span className="tabular-nums">{t("club.gv.counts", { yes: i.yes, no: i.no ?? 0, abstain: i.abstain ?? 0 })}</span> : null}
                  </p>
                ) : null}
              </div>
            </section>
          );
        })}
      </Card>
      <a href={`/events/${a.eventId}/assembly/print?doc=${minutes ? "minutes" : "agenda"}`} target="_blank" rel="noopener" className={buttonClasses("secondary", "md", "mt-4")}><Printer className="h-4 w-4" aria-hidden /> {t("club.gv.print")}</a>
    </div>
  );
}
