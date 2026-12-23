import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/tenant";
import { bookingInvoiceFor } from "@/lib/pdf/invoice-source";
import { InvoicePdfLink } from "@/modules/billing/ui/pdf-link";
import { InvoiceDocument, PrintShell } from "@/components/invoice-document";
import { PrintButton } from "@/components/print-button";

export const metadata = { title: "Rechnung" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  // Kein requireModule: das Mitglied eines Partnervereins soll seine Rechnung auch dann öffnen können,
  // wenn der eigene Verein das Modul später ausschaltet. Im eigenen Verein prüft bookingInvoiceFor das Modul.
  const ctx = await requireTenant();
  const { id } = await params;
  const found = await bookingInvoiceFor(ctx, id);
  if (!found) notFound();
  const { booking: b, inv, doc } = found;
  return (
    <PrintShell
      title={`${doc.title} ${inv.number}`}
      subtitle={`A4 · ${inv.status === "PAID" && b.paymentStatus === "REFUNDED" ? "erstattet" : inv.status === "PAID" ? "bezahlt" : inv.status === "CANCELLED" ? "storniert" : "offen"}`}
      action={<div className="flex shrink-0 items-center gap-2"><InvoicePdfLink kind="booking" id={b.id} tone="print" /><PrintButton /></div>}
    >
      <InvoiceDocument {...doc} />
    </PrintShell>
  );
}
