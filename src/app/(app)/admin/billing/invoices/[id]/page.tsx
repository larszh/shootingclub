import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBillingAdmin } from "@/modules/billing/guard";
import { db } from "@/lib/db";
import { feeInvoiceToday } from "@/modules/billing/fee-run";
import { RecalculateButton } from "@/modules/billing/ui/recalculate-button";
import { getInvoiceWithParts } from "@/modules/billing/queries";
import { feeInvoiceTitle } from "@/modules/billing/fee-title";
import { FEE_INVOICE_STATUS, feeOpenCents, feePaidCents } from "@/modules/billing/types";
import { PartPaymentForm, RemovePartButton } from "@/modules/billing/ui/part-payment-form";
import { InvoicePdfLink } from "@/modules/billing/ui/pdf-link";
import { Alert, Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { displayUserName, formatDate, formatMoneyLocale } from "@/lib/i18n/core";
import { getRequestLocale, getT } from "@/lib/i18n";
import { todayZurich } from "@/lib/time";

export async function generateMetadata() {
  return { title: getT(await getRequestLocale())("club.part.title") };
}

/** Zahlungen an eine Beitragsrechnung: was eingegangen ist, was offen bleibt, Teilzahlung erfassen. */
export default async function InvoicePaymentsPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireBillingAdmin();
  const locale = await getRequestLocale();
  const t = getT(locale);
  const inv = await getInvoiceWithParts(ctx.tenant.id, (await params).id);
  if (!inv) notFound();
  const money = (c: number) => formatMoneyLocale(c, locale, inv.currency);
  const paid = feePaidCents(inv);
  const open = feeOpenCents(inv);
  const share = inv.amountCents ? Math.round((paid / inv.amountCents) * 100) : 0;
  const editable = inv.status === "OPEN" || (inv.status === "PAID" && inv.paidCents >= inv.amountCents);
  // Austritt, neue Kategorie oder geänderte Regeln: Was wäre die Rechnung heute?
  const today = await feeInvoiceToday(db, ctx.tenant.id, inv);
  const untouched = inv.status === "OPEN" && inv.paidCents === 0;
  // Mit eingegangenem Geld interessiert nur, ob jemand zu viel bezahlt hat (Austritt unter dem Jahr).
  const changed = today && today.totalCents !== inv.amountCents && (untouched || (today.totalCents < inv.amountCents && today.partial)) ? today : null;
  const online = inv.payments.filter((p) => p.status === "PAID" && !inv.partPayments.some((x) => x.paymentId === p.id));
  const over = changed ? paid - online.reduce((s, p) => s + p.refundedCents, 0) - changed.totalCents : 0;
  const back = inv.run ? { href: `/admin/billing/runs/${inv.run.id}`, label: inv.run.title } : { href: `/admin/billing/invoices?year=${inv.year}`, label: t("adm1.bill.tab.invoices") };

  return (
    <div>
      <PageHeader title={inv.memberName} subtitle={`${feeInvoiceTitle(inv, t("bookings.detail.invoice"))} · ${inv.number}`} back={back}
        action={<Badge tone={FEE_INVOICE_STATUS[inv.status]?.tone ?? "neutral"}>{t(`money.status.${inv.status}`)}</Badge>} />

      <Card className="animate-rise p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-xs text-ink-3">{t("club.part.open")}</div>
            <div className="text-2xl font-semibold tabular-nums">{money(open)}</div>
          </div>
          <div className="text-right text-xs text-ink-3">{t("club.part.of", { paid: money(paid), total: money(inv.amountCents) })}</div>
        </div>
        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100} aria-label={t("club.part.already")}>
          <div className="h-full rounded-full bg-ok" style={{ width: `${share}%` }} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/billing/invoices/${inv.id}/print`} target="_blank" className="press inline-flex h-11 items-center rounded-control border border-line px-3 text-sm font-medium">{t(inv.status === "OPEN" ? "adm1.inv.qrInvoice" : "adm1.inv.invoice")}</Link>
          <InvoicePdfLink kind="fee" id={inv.id} number={inv.number} className="text-sm" />
        </div>
      </Card>

      {inv.detail ? <p className="mt-3 px-1 text-sm text-ink-2">{inv.detail}</p> : null}

      {changed && (untouched || over > 0) ? (
        <Card className="animate-rise mt-3 space-y-3 p-4">
          <div>
            <h3 className="font-semibold">{t("club.fee.recalc.title")}</h3>
            <p className="mt-1 text-sm text-ink-2">{t("club.fee.recalc.text", { amount: money(changed.totalCents), old: money(inv.amountCents) })}</p>
            {changed.plan.length === 1 && changed.plan[0]!.detail ? <p className="text-sm text-ink-3">{changed.plan[0]!.detail}</p> : null}
          </div>
          {untouched ? <RecalculateButton invoiceId={inv.id} number={inv.number} amount={changed.totalCents > 0 ? money(changed.totalCents) : null} /> : (
            <>
              <Alert tone="info">{t("club.fee.recalc.over", { amount: money(over) })}</Alert>
              {online[0] ? <Link href={`/admin/bookings/payments/${online[0].id}`} className="press inline-flex h-11 items-center rounded-control border border-line px-3 text-sm font-medium">{t("club.part.refund")}</Link> : null}
            </>
          )}
        </Card>
      ) : null}

      {open > 0 ? (
        <>
          <SectionTitle>{t("club.part.add")}</SectionTitle>
          <PartPaymentForm key={open} invoiceId={inv.id} openCents={open} currency={inv.currency} today={todayZurich()} />
        </>
      ) : null}

      <SectionTitle>{t("club.part.received")}</SectionTitle>
      <Card className="animate-rise divide-y divide-line overflow-hidden">
        {inv.partPayments.map((p) => (
          <div key={p.id} className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <div className="font-medium tabular-nums">{money(p.amountCents)}</div>
              <div className="text-xs text-ink-3">{[formatDate(p.paidAt, locale), t(`club.part.method.${p.method}`), displayUserName(p.createdByName, t)].filter(Boolean).join(" · ")}</div>
              {p.note ? <div className="mt-0.5 text-sm break-words text-ink-2">{p.note}</div> : null}
            </div>
            {p.method === "ONLINE" && p.paymentId ? (
              <Link href={`/admin/bookings/payments/${p.paymentId}`} className="press inline-flex h-11 shrink-0 items-center rounded-control border border-line px-3 text-xs font-medium">{t("club.part.refund")}</Link>
            ) : editable ? <RemovePartButton partId={p.id} amount={money(p.amountCents)} /> : null}
          </div>
        ))}
        {/* Auf einmal (oder als Rest) bezahlt: steht nur als Status an der Rechnung */}
        {inv.status === "PAID" && inv.paidCents < inv.amountCents ? (
          <div className="px-4 py-3">
            <div className="font-medium tabular-nums">{money(inv.amountCents - inv.paidCents)}</div>
            {inv.paidAt ? <div className="text-xs text-ink-3">{t("adm1.inv.paidOn", { date: formatDate(inv.paidAt, locale) })}</div> : null}
          </div>
        ) : null}
        {!inv.partPayments.length && inv.status !== "PAID" ? <p className="p-4 text-sm text-ink-3">{t("club.part.none")}</p> : null}
      </Card>
    </div>
  );
}
