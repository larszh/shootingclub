import { describe, expect, it } from "vitest";
import type { InvoiceDocumentProps } from "@/components/invoice-document";
import { renderQrBillSvg } from "@/lib/qr-bill";
import { createQrReference } from "@/lib/qr-reference";
import { renderInvoicePdf } from "./invoice-pdf";

const payee = { name: "Société de tir «Zürich–Genève»", street: "Schützenstrasse 1a", zip: "8000", city: "Zürich", iban: "CH9300762011623852957" };
const debtor = { name: "Zoë Kovačić-Müller", email: "zoe@example.ch", street: "Rue de l’Église 12", zip: "1204", city: "Genève", memberNumber: "42" };

async function sample(over: Partial<InvoiceDocumentProps> = {}): Promise<InvoiceDocumentProps> {
  const doc: InvoiceDocumentProps = {
    locale: "de", title: "Rechnung", number: "MB-2026-0042", issuedAt: new Date("2026-01-15T10:00:00Z"), dueAt: new Date("2026-02-14T10:00:00Z"),
    status: "OPEN", currency: "CHF", payee, debtor, lines: [{ label: "Jahresbeitrag 2026", sublabel: "Aktivmitglied", amountCents: 123450 }], totalCents: 123450, note: "Besten Dank für die prompte Zahlung.", ...over,
  };
  const qrSvg = doc.status === "OPEN"
    ? await renderQrBillSvg({ amountCents: doc.totalCents, currency: doc.currency, creditor: { ...payee, iban: doc.payee.iban ?? "" }, debtor: doc.debtor, message: "x", reference: doc.reference, locale: doc.locale })
    : null;
  return { ...doc, qrSvg };
}

const pages = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;

describe("renderInvoicePdf", () => {
  it("creates a one-page A4 PDF for a normal invoice in every language", async () => {
    for (const locale of ["de", "fr", "it", "en"]) {
      const doc = await sample({ locale });
      expect(doc.qrSvg).toBeTruthy();
      const pdf = await renderInvoicePdf({ doc, qrMessage: "Jahresbeitrag 2026 MB-2026-0042" });
      expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
      expect(pdf.toString("latin1").trimEnd().endsWith("%%EOF")).toBe(true);
      expect(pages(pdf)).toBe(1);
    }
  });

  it("stays on one page with a QR-IBAN and reference", async () => {
    const reference = createQrReference("20260042");
    const doc = await sample({ payee: { ...payee, iban: "CH4431999123000889012" }, reference });
    expect(doc.qrSvg).toBeTruthy();
    expect(pages(await renderInvoicePdf({ doc, qrMessage: "MB-2026-0042" }))).toBe(1);
  });

  it("falls back to payment details as text without a payment part", async () => {
    const noIban = await sample({ payee: { ...payee, iban: null } });
    expect(noIban.qrSvg).toBeNull();
    expect(pages(await renderInvoicePdf({ doc: noIban, qrMessage: "" }))).toBe(1);
    for (const status of ["PAID", "CANCELLED"]) expect(pages(await renderInvoicePdf({ doc: await sample({ status }), qrMessage: "" }))).toBe(1);
  });

  it("moves only the payment part to page 2 when the first page is full", async () => {
    const items = Array.from({ length: 24 }, (_, i) => ({ date: new Date("2026-03-01T18:00:00Z"), label: `${i + 1} × Rivella`, amountCents: 400 }));
    const doc = await sample({ lines: [{ label: "Schützenstube", amountCents: 9600, items }], totalCents: 9600 });
    expect(pages(await renderInvoicePdf({ doc, qrMessage: "x" }))).toBe(2);
  });

  it("spreads many lines over proper pages", async () => {
    const items = Array.from({ length: 130 }, (_, i) => ({ date: new Date("2026-03-01T18:00:00Z"), label: `${i + 1} × Rivella rot 🍹`, amountCents: 400 }));
    const doc = await sample({ lines: [{ label: "Schützenstube", amountCents: 52000, items }], totalCents: 52000 });
    expect(pages(await renderInvoicePdf({ doc, qrMessage: "x" }))).toBe(4);
    const lines = Array.from({ length: 40 }, (_, i) => ({ label: `Position ${i + 1}`, sublabel: "Menge 1 Schachtel", amountCents: 100 }));
    expect(pages(await renderInvoicePdf({ doc: await sample({ lines, totalCents: 4000 }), qrMessage: "x" }))).toBe(4);
  });
});
