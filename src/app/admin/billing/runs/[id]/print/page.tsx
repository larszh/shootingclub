import { notFound } from "next/navigation";
import { requireBillingAdmin } from "@/modules/billing/guard";
import { db } from "@/lib/db";
import { getRun, listInvoices } from "@/modules/billing/queries";
import { buildFeeInvoiceDocument } from "@/modules/billing/render";
import { getBillingProfile } from "@/modules/billing/profile";
import { getRequestLocale, getT, getTenantLocale } from "@/lib/i18n";
import { isOverdue } from "@/modules/billing/dates";
import { InvoiceDocument, PrintShell } from "@/components/invoice-document";
import { PrintButton } from "@/components/print-button";

export async function generateMetadata() {
  return { title: getT(await getRequestLocale())("club.post.meta") };
}

/** Alle Rechnungen eines Jahreslaufs hintereinander, je eine A4-Seite. ?filter=open|all|overdue|post (offen und ohne E-Mail), &reminder=1 für Zahlungserinnerungen. */
export default async function RunPrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ filter?: string; reminder?: string }> }) {
  const ctx = await requireBillingAdmin();
  const { id } = await params;
  const sp = await searchParams;
  const run = await getRun(ctx.tenant.id, id);
  if (!run) notFound();
  const reminder = sp.reminder === "1";
  let invoices = await listInvoices(ctx.tenant.id, { runId: run.id, status: sp.filter === "all" ? undefined : "OPEN" });
  if (sp.filter === "post") invoices = invoices.filter((i) => !i.memberEmail);
  if (sp.filter === "overdue" || reminder) invoices = invoices.filter((i) => i.status === "OPEN" && isOverdue(i.dueAt));
  const [profile, locale] = await Promise.all([getBillingProfile(ctx.tenant.id, ctx.tenant.name), getTenantLocale(ctx.tenant.id)]);
  const memberships = await db.membership.findMany({ where: { id: { in: invoices.map((i) => i.membershipId).filter((x): x is string => !!x) } }, select: { id: true, memberNumber: true } });
  const docs = await Promise.all(invoices.map((inv) => buildFeeInvoiceDocument({ ...inv, run, membership: memberships.find((m) => m.id === inv.membershipId) ?? null }, ctx.tenant.id, ctx.tenant.name, { reminder, profile, locale })));
  const t = getT(await getRequestLocale());
  return (
    <PrintShell title={t(reminder ? "club.post.reminders" : "club.post.invoices", { run: run.title })} subtitle={t(`club.post.pages.${docs.length === 1 ? "one" : "other"}`, { n: docs.length })} action={<PrintButton />}>
      {docs.length === 0 ? <p className="text-sm text-neutral-600 py-10">{t("club.post.none")}</p> : docs.map((d) => <InvoiceDocument key={d.number} {...d} />)}
    </PrintShell>
  );
}
