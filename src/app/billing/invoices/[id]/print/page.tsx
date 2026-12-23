import { notFound } from "next/navigation";
import { requireModule } from "@/lib/tenant";
import { feeInvoiceFor } from "@/lib/pdf/invoice-source";
import { InvoicePdfLink } from "@/modules/billing/ui/pdf-link";
import { InvoiceDocument, PrintShell } from "@/components/invoice-document";
import { PrintButton } from "@/components/print-button";

export const metadata = { title: "Beitragsrechnung" };

export default async function FeeInvoicePrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ reminder?: string }> }) {
  const ctx = await requireModule("billing");
  const { id } = await params;
  const { reminder } = await searchParams;
  const found = await feeInvoiceFor(ctx, id, { reminder: reminder === "1" });
  if (!found) notFound();
  const { inv, doc } = found;
  return (
    <PrintShell
      title={`${doc.title} ${inv.number}`}
      subtitle={`${inv.memberName} · ${inv.status === "PAID" ? "bezahlt" : inv.status === "CANCELLED" ? "storniert" : "offen"}`}
      action={<div className="flex shrink-0 items-center gap-2"><InvoicePdfLink kind="fee" id={inv.id} reminder={found.reminder} tone="print" /><PrintButton /></div>}
    >
      <InvoiceDocument {...doc} />
    </PrintShell>
  );
}
