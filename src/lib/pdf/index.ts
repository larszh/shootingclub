import "server-only";
import type { InvoiceDocumentData } from "@/modules/billing/render";
import { getT } from "@/lib/i18n";
import { invoicePdfFilename } from "./attachment";
import { renderInvoicePdf } from "./invoice-pdf";
import { invoiceForMail } from "./invoice-source";

export type PdfFile = { filename: string; content: Buffer };

/** PDF mit Dateiname in der Sprache des Vereins, z.B. «Rechnung-MB-2026-0042.pdf». */
export async function invoicePdfFile(data: InvoiceDocumentData): Promise<PdfFile> {
  const { qrMessage, ...doc } = data;
  const content = await renderInvoicePdf({ doc, qrMessage });
  return { filename: invoicePdfFilename(doc.title ?? getT(doc.locale)("invoice.title"), doc.number), content };
}

/** Anhang einer Mail (MailMessage.attachRef) erzeugen. null = keiner nötig, siehe invoiceForMail. */
export async function mailAttachment(attachRef: string, mailTenantId: string | null): Promise<PdfFile | null> {
  const data = await invoiceForMail(attachRef, mailTenantId);
  return data ? invoicePdfFile(data) : null;
}
