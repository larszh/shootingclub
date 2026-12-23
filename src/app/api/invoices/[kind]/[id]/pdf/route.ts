import { NextResponse, type NextRequest } from "next/server";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requireModule, requireTenant } from "@/lib/tenant";
import { requireAmmo } from "@/modules/ammo/guard";
import { invoicePdfFile } from "@/lib/pdf";
import { isInvoiceId, isInvoiceKind, type InvoiceKind } from "@/lib/pdf/attachment";
import { ammoInvoiceFor, bookingInvoiceFor, feeInvoiceFor } from "@/lib/pdf/invoice-source";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Gleiche Zugriffsregeln wie die Druckansichten (ohne Anmeldung oder Modul: Weiterleitung). */
async function load(kind: InvoiceKind, id: string, reminder: boolean) {
  if (kind === "fee") return feeInvoiceFor(await requireModule("billing"), id, { reminder });
  if (kind === "booking") return bookingInvoiceFor(await requireTenant(), id);
  return ammoInvoiceFor(await requireAmmo(), id);
}

/**
 * Rechnung als PDF herunterladen: /api/invoices/fee|booking|ammo/<id>/pdf (ids wie bei der Druckansicht).
 * ?reminder=1 liefert Beitragsrechnungen für die Verwaltung als Zahlungserinnerung.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const text = async (key: string, status: number) =>
    new NextResponse(getT(await getRequestLocale())(key), { status, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
  if (!isInvoiceKind(kind) || !isInvoiceId(id)) return text("pdf.notFound", 404);
  const found = await load(kind, id, req.nextUrl.searchParams.get("reminder") === "1");
  if (!found) return text("pdf.notFound", 404);
  try {
    const { filename, content } = await invoicePdfFile(found.doc);
    return new NextResponse(new Uint8Array(content), {
      headers: { ...headers, "Content-Type": "application/pdf", "Content-Length": String(content.length), "Content-Disposition": `attachment; filename="${filename}"` },
    });
  } catch (e) {
    console.error("PDF-Rechnung konnte nicht erstellt werden:", e instanceof Error ? e.message : e);
    return text("pdf.failed", 500);
  }
}
