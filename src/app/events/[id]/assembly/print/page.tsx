import { notFound } from "next/navigation";
import { PrintShell } from "@/components/invoice-document";
import { PrintButton } from "@/components/print-button";
import { db } from "@/lib/db";
import { getRequestLocale, getT, getTenantLocale } from "@/lib/i18n";
import { requireModule } from "@/lib/tenant";
import { PrintSheet, PrintTable, SignatureLines, printedAt } from "@/modules/ammo/ui/print-sheet";
import { longDateL, whenLabelL } from "@/modules/events/ui/i18n";
import { getAssemblyByEvent, listAssemblyPeople } from "@/modules/assembly/queries";
import { asKind, asResult, attendanceTotals } from "@/modules/assembly/rules";

export async function generateMetadata() {
  return { title: getT(await getRequestLocale())("club.gv.title") };
}

/** Druck in der Vereinssprache. ?doc=agenda (Einladung), list (Präsenzliste zum Unterschreiben), minutes (Protokoll). */
export default async function AssemblyPrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ doc?: string }> }) {
  const ctx = await requireModule("events");
  const { id } = await params;
  const { doc } = await searchParams;
  const a = await getAssemblyByEvent(ctx.tenant.id, id.slice(0, 64));
  if (!a) notFound();
  const manager = ctx.can("events.manage");
  // Mitglieder nur, was freigegeben ist. Die Präsenzliste mit allen Namen bleibt bei den Verantwortlichen.
  if (!manager && !(doc === "minutes" ? a.minutesPublishedAt : doc === "agenda" ? a.agendaPublishedAt || a.minutesPublishedAt : null)) notFound();
  const locale = await getTenantLocale(ctx.tenant.id);
  const t = getT(locale);
  const where = [longDateL(a.event.startsAt, locale), whenLabelL(a.event, locale), a.event.location].filter(Boolean).join(" · ");
  const kindOf = doc === "minutes" || doc === "list" ? doc : "agenda";
  const title = t(`club.gv.print.${kindOf}`);
  const footer = t("club.gv.printed", { date: printedAt(locale) });

  let body: React.ReactNode;
  if (kindOf === "list") {
    const people = (await listAssemblyPeople(a)).filter((p) => p.state !== "EXCUSED");
    body = <PrintTable head={["#", t("club.gv.p.name"), t("club.gv.p.vote"), t("club.gv.p.signature")]} align={["right", "left", "left", "left"]}
      rows={people.map((p, i) => [String(i + 1), p.name, (p.state ? p.canVote : p.memberVotes) ? t("club.gv.p.yes") : "", <div key="s" className="h-6 w-[70mm]" />])} />;
  } else {
    const minutes = kindOf === "minutes";
    const totals = attendanceTotals(a.attendees);
    const names = (state: string, guest: boolean) => a.attendees.filter((x) => x.state === state && !x.userId === guest).map((x) => x.user?.name ?? x.guestName ?? "").sort((x, y) => x.localeCompare(y, "de")).join(", ");
    const address = await db.tenant.findUnique({ where: { id: ctx.tenant.id }, select: { city: true } });
    body = (
      <>
        {minutes ? (
          <table className="mb-5 w-full text-left align-top"><tbody>
            {([
              [t("club.gv.chair"), a.chair], [t("club.gv.secretary"), a.secretary], [t("club.gv.counters"), a.counters],
              [t("club.gv.tab.people"), t("club.gv.presence", { present: totals.present, voters: totals.voters })],
              // Namen nur in der Fassung für die Verantwortlichen
              ...(manager ? [[t("club.gv.p.present"), names("PRESENT", false)], [t("club.gv.guests"), names("PRESENT", true)], [t("club.gv.p.excused"), names("EXCUSED", false)]] : []),
            ] as Array<[string, string | null]>).filter(([, v]) => v).map(([k, v]) => <tr key={k} className="align-top"><th className="w-[38mm] py-0.5 pr-3 font-medium text-neutral-600">{k}</th><td className="py-0.5">{v}</td></tr>)}
          </tbody></table>
        ) : <p className="mb-5">{t("club.gv.invitation", { title: a.event.title })}</p>}
        <ol className="space-y-4">
          {a.items.map((i, n) => {
            const kind = asKind(i.kind);
            const result = asResult(i.result);
            return (
              <li key={i.id} className="flex gap-3">
                <span className="w-7 shrink-0 text-right font-semibold tabular-nums">{n + 1}.</span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold [break-after:avoid]">{i.title}</div>
                  {i.description ? <p className="mt-0.5 whitespace-pre-line break-words text-neutral-700">{i.description}</p> : null}
                  {minutes && i.minutes ? <p className="mt-1.5 whitespace-pre-line break-words">{i.minutes}</p> : null}
                  {minutes && kind !== "INFO" && (result || i.yes !== null) ? (
                    <p className="mt-1.5 font-medium">{[result ? t(`club.gv.res.${kind}.${result}`) : null, i.yes !== null ? t("club.gv.counts", { yes: i.yes, no: i.no ?? 0, abstain: i.abstain ?? 0 }) : null].filter(Boolean).join(". ")}</p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
        {minutes ? <SignatureLines labels={[`${t("club.gv.chair")}${a.chair ? `: ${a.chair}` : ""}`, `${t("club.gv.secretary")}${a.secretary ? `: ${a.secretary}` : ""}`]} /> : address?.city ? <p className="mt-8 text-neutral-600">{address.city}, {ctx.tenant.name}</p> : null}
      </>
    );
  }
  return (
    <PrintShell title={title} subtitle={a.event.title} action={<PrintButton />}>
      {/* Mehrseitig: Rand auf jeder Seite statt nur auf der ersten */}
      <style>{"@media print { @page { margin: 14mm 0 12mm; } .gv-print > div { min-height: 0 !important; } .gv-print > div > div:first-child { padding-top: 0 !important; } }"}</style>
      <div className="gv-print"><PrintSheet tenantName={ctx.tenant.name} title={kindOf === "agenda" ? a.event.title : `${title}: ${a.event.title}`} subtitle={where} footer={footer}>{body}</PrintSheet></div>
    </PrintShell>
  );
}
