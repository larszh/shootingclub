import { notFound } from "next/navigation";
import { requireAmmo } from "@/modules/ammo/guard";
import { PAYMENT_STATUS } from "@/modules/ammo/types";
import { ammoInvoiceFor } from "@/lib/pdf/invoice-source";
import { InvoicePdfLink } from "@/modules/billing/ui/pdf-link";
import { InvoiceDocument, PrintShell } from "@/components/invoice-document";
import { PrintButton } from "@/components/print-button";

export const metadata = { title: "Munitionsrechnung" };

/** Druckbare Munitionsrechnung mit QR-Zahlteil. Sichtbar für Käufer und Verwaltung («ammo.manage»). */
export default async function AmmoInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAmmo();
  const { id } = await params;
  const found = await ammoInvoiceFor(ctx, id);
  if (!found) notFound();
  const { order, doc } = found;
  return (
    <PrintShell
      title={`Munitionsrechnung ${order.invoiceNumber}`}
      subtitle={`${order.user?.name ?? "Mitglied"} · ${(PAYMENT_STATUS[order.paymentStatus]?.label ?? "").toLowerCase()}`}
      action={<div className="flex shrink-0 items-center gap-2"><InvoicePdfLink kind="ammo" id={order.id} tone="print" /><PrintButton /></div>}
    >
      <InvoiceDocument {...doc} />
    </PrintShell>
  );
}
