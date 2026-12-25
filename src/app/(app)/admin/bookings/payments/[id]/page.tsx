import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requirePermission } from "@/lib/tenant";
import { Alert, Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { displayUserName, formatDateTime, formatMoneyLocale } from "@/lib/i18n/core";
import { getRequestLocale, getT } from "@/lib/i18n";
import { PAYMENT_ROW_STATUS, providerLabel } from "@/lib/payments/catalog";
import { getActiveProvider } from "@/lib/payments";
import { paymentReviewFromDetails } from "@/lib/payments/logic";
import { getTenantPayment } from "@/lib/payments/refund";
import { refundableCents, refundBlock } from "@/lib/payments/refund-rules";
import { RefundForm, ResolveRefund } from "@/lib/payments/ui/refund-form";
import { feeInvoiceTitle } from "@/modules/billing/fee-title";
import { bookerName } from "@/modules/bookings/guest";

export async function generateMetadata() {
  return { title: getT(await getRequestLocale())("club.refund.payment") };
}

const REFUND_TONE = { DONE: "ok", PENDING: "warn", FAILED: "neutral" } as const;

/** Eine Online-Zahlung: Angaben, Rückerstattung über den Anbieter und Verlauf. */
export default async function PaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePermission("tenant.manage");
  if (!ctx.hasModule("bookings") && !ctx.hasModule("billing")) redirect("/?module=bookings");
  const locale = await getRequestLocale();
  const t = getT(locale);
  const p = await getTenantPayment(ctx.tenant.id, (await params).id);
  if (!p) notFound();

  const money = (cents: number) => formatMoneyLocale(cents, locale, p.currency);
  const provider = providerLabel(p.provider);
  const status = PAYMENT_ROW_STATUS[p.status] ?? { tone: "neutral" as const };
  const review = paymentReviewFromDetails(p.detailsJson);
  const rest = refundableCents(p, p.refunds);
  const block = refundBlock({ status: p.status, amountCents: p.amountCents, bookingPaymentStatus: p.booking?.paymentStatus }, p.refunds, rest);
  const active = block ? null : await getActiveProvider(ctx.tenant.id, p.provider);
  const open = p.refunds.find((r) => r.status === "PENDING");
  const fee = p.feeInvoice;
  const doc = fee
    ? { href: `/billing/invoices/${fee.id}/print`, label: `${feeInvoiceTitle(fee, t("bookings.detail.invoice"))} · ${fee.number}`, external: true }
    : p.booking
      ? { href: `/bookings/${p.booking.id}`, label: `${p.booking.resource.name} · ${formatDateTime(p.booking.startsAt, locale)}`, external: false }
      : p.eventGuest
        ? { href: `/events/${p.eventGuest.event.id}`, label: `${p.eventGuest.event.title} · ${formatDateTime(p.eventGuest.event.startsAt, locale)}`, external: false }
        : null;

  return (
    <div>
      <PageHeader title={t("club.refund.payment")} subtitle={`${money(p.amountCents)} · ${provider}`} back={{ href: "/admin/bookings/payments", label: t("adm1.bk.providers") }}
        action={<Badge tone={p.refundedCents && p.status === "PAID" ? "outline" : status.tone}>{p.refundedCents && p.status === "PAID" ? t("club.refund.partly") : t(`adm1.bk.pay.status.${p.status}`)}</Badge>} />

      {review && !p.refundedCents && !open ? <div className="mb-4"><Alert tone="warn" title={t(review.kind === "REFUND" ? "adm1.bk.pay.reviewRefund" : "adm1.bk.pay.reviewAmount")}>{review.note}</Alert></div> : null}
      {open ? (
        <div className="mb-4">
          <Alert tone="warn" title={t("club.refund.open")}>
            {t("club.refund.openText", { provider, amount: money(open.amountCents) })}
            <ResolveRefund refundId={open.id} />
          </Alert>
        </div>
      ) : null}

      <Card className="animate-rise divide-y divide-line overflow-hidden">
        <Row k={t("club.refund.amount")} v={<span className="tabular-nums">{money(p.amountCents)}</span>} />
        {p.refundedCents ? <Row k={t("club.refund.refunded")} v={<span className="tabular-nums">{money(p.refundedCents)}</span>} /> : null}
        <Row k={t("club.refund.date")} v={formatDateTime(p.paidAt ?? p.createdAt, locale)} />
        <Row k={t("club.refund.member")} v={displayUserName(fee?.memberName ?? (p.booking ? bookerName(p.booking) : null) ?? p.eventGuest?.name, t) ?? "–"} />
        {doc ? <Row k={t("club.refund.doc")} v={<Link href={doc.href} target={doc.external ? "_blank" : undefined} className="underline underline-offset-2">{doc.label}</Link>} /> : null}
        <Row k={t("club.refund.provider")} v={provider} />
        <Row k={t("club.refund.ref")} v={<span className="font-mono text-xs break-all">{p.providerRef}</span>} />
      </Card>

      {p.status === "PAID" && !open ? (
        <>
          <SectionTitle>{t("club.refund.title")}</SectionTitle>
          {block ? <Alert tone="info">{t(`club.refund.err.${block}`, { max: money(rest) })}</Alert>
            : active ? <RefundForm paymentId={p.id} maxCents={rest} currency={p.currency} provider={provider} />
              : <Alert tone="info">{t("club.refund.err.provider")}</Alert>}
        </>
      ) : null}

      {p.refunds.length ? (
        <>
          <SectionTitle>{t("club.refund.history")}</SectionTitle>
          <Card className="animate-rise divide-y divide-line overflow-hidden">
            {p.refunds.map((r) => (
              <div key={r.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="font-medium tabular-nums">{money(r.amountCents)}</div>
                  <div className="text-xs text-ink-3">{[formatDateTime(r.doneAt ?? r.createdAt, locale), displayUserName(r.createdByName, t)].filter(Boolean).join(" · ")}</div>
                  {r.reason ? <div className="mt-0.5 text-sm text-ink-2">{r.reason}</div> : null}
                  {r.error ? <div className="mt-0.5 text-xs break-words text-ink-3">{r.error}</div> : null}
                </div>
                <Badge tone={REFUND_TONE[r.status as keyof typeof REFUND_TONE] ?? "neutral"}>{t(`club.refund.status.${r.status}`)}</Badge>
              </div>
            ))}
          </Card>
        </>
      ) : null}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex items-start justify-between gap-4 px-4 py-3 text-sm"><span className="shrink-0 text-ink-3">{k}</span><span className="min-w-0 text-right font-medium">{v}</span></div>;
}
