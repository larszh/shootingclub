import { describe, expect, it } from "vitest";
import dict from "@/lib/i18n/extra/invoice-pdf";
import { formatMoneyLocale } from "@/lib/i18n/core";
import { feeReminderAttachRef, invoiceAttachRef, invoiceFromPrintHref, invoicePdfFilename, invoicePdfPath, isInvoiceId, isInvoiceKind, parseAttachRef, shouldAttachInvoice } from "./attachment";
import { toWinAnsi, toWinAnsiLine } from "./sanitize";

describe("toWinAnsi", () => {
  it("keeps umlauts, French and Italian accents, guillemets, dashes and the euro sign", () => {
    const s = "äöüÄÖÜß éèêëçàâùûîïôœŒÉÀ ìòù «Test» “x” – — … ’ € · × ½";
    expect(toWinAnsi(s)).toBe(s);
  });

  it("replaces special spaces, dashes and quotes", () => {
    expect(toWinAnsi("1\u202F234.50")).toBe("1\u00A0234.50");
    expect(toWinAnsi("a\u2009b\tc\u200Bd\u00ADe")).toBe("a b cde");
    expect(toWinAnsi("−5 1‑2 3′")).toBe("-5 1-2 3'");
    expect(toWinAnsi(formatMoneyLocale(123450, "fr"))).toMatch(/^1\u00A0234\.50\u00A0CHF$/);
  });

  it("transliterates letters outside WinAnsi and drops emoji", () => {
    expect(toWinAnsi("Kovačić Łukasz Đorđe Şahin İnci ẞ")).toBe("Kovacic Lukasz Dorde Sahin Inci SS");
    expect(toWinAnsi("Stand 🎯 1 👨‍👩‍👧 🇨🇭!")).toBe("Stand  1  !");
    expect(toWinAnsi("Zu\u0308rich")).toBe("Zürich");
    expect(toWinAnsi("ﬁn Дом")).toBe("fin ???");
  });

  it("handles line breaks, control characters and empty input", () => {
    expect(toWinAnsi("a\r\nb\rc\nd\u0007")).toBe("a\nb\nc\nd");
    expect(toWinAnsi(null)).toBe("");
    expect(toWinAnsiLine(" a\u00A0\n b\u202Fc ")).toBe("a b c");
  });

  it("only returns characters pdfkit can encode", () => {
    let all = "";
    for (let c = 1; c < 0x3000; c++) all += String.fromCodePoint(c);
    for (const ch of toWinAnsi(all)) expect(ch === "\n" || ch.codePointAt(0)! <= 0xff || "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ".includes(ch), `U+${ch.codePointAt(0)!.toString(16)}`).toBe(true);
  });
});

describe("file name, path and attachRef", () => {
  it("creates clean ASCII names", () => {
    expect(invoicePdfFilename("Rechnung", "MB-2026-0042")).toBe("Rechnung-MB-2026-0042.pdf");
    expect(invoicePdfFilename("Rappel de paiement", "R/2026 \"é\r\n..\\x")).toBe("Rappel-de-paiement-R-2026-e-x.pdf");
    expect(invoicePdfFilename("Übersicht", "Ä1")).toBe("Uebersicht-Ae1.pdf");
    expect(invoicePdfFilename("", "«»")).toBe("Rechnung.pdf");
  });

  it("round-trips the reference and rejects anything else", () => {
    for (const kind of ["fee", "booking", "ammo"] as const) expect(parseAttachRef(invoiceAttachRef(kind, "cmx123"))).toEqual({ kind, id: "cmx123" });
    expect(invoiceAttachRef("booking", "b1")).toBe("booking-invoice:b1");
    expect(parseAttachRef(feeReminderAttachRef("cmx123"))).toEqual({ kind: "fee", id: "cmx123", reminder: true });
    for (const bad of [null, undefined, "", "fee-reminder:../x", "fee-invoice:", "file-invoice:x", "fee-invoice:../x", "fee-invoice:a b", "fee:x"]) expect(parseAttachRef(bad)).toBeNull();
    expect(isInvoiceKind("fee")).toBe(true);
    expect(isInvoiceKind("constructor")).toBe(false);
    expect(isInvoiceId("a/b")).toBe(false);
    expect(invoicePdfPath("fee", "x", { reminder: true })).toBe("/api/invoices/fee/x/pdf?reminder=1");
  });
});

describe("invoiceFromPrintHref", () => {
  it("maps print pages to invoices", () => {
    expect(invoiceFromPrintHref("/billing/invoices/f1/print")).toEqual({ kind: "fee", id: "f1" });
    expect(invoiceFromPrintHref("/bookings/b1/invoice")).toEqual({ kind: "booking", id: "b1" });
    expect(invoiceFromPrintHref("/ammo/a1/invoice")).toEqual({ kind: "ammo", id: "a1" });
    expect(invoiceFromPrintHref("/bookings/b1")).toBeNull();
  });
});

describe("shouldAttachInvoice", () => {
  const base = { enabled: true, tenantIds: ["owner", null], mailTenantId: "owner", invoiceStatus: "OPEN" };
  it("attaches open and paid invoices of the same club", () => {
    expect(shouldAttachInvoice(base)).toBe(true);
    expect(shouldAttachInvoice({ ...base, invoiceStatus: "PAID" })).toBe(true);
    expect(shouldAttachInvoice({ ...base, tenantIds: ["owner", "partner"], mailTenantId: "partner" })).toBe(true);
  });
  it("skips when switched off, cancelled or from another club", () => {
    expect(shouldAttachInvoice({ ...base, enabled: false })).toBe(false);
    expect(shouldAttachInvoice({ ...base, invoiceStatus: "CANCELLED" })).toBe(false);
    expect(shouldAttachInvoice({ ...base, sourceCancelled: true })).toBe(false);
    expect(shouldAttachInvoice({ ...base, mailTenantId: "other" })).toBe(false);
    expect(shouldAttachInvoice({ ...base, mailTenantId: null })).toBe(false);
  });
});

describe("invoice-pdf dictionary", () => {
  it("has the same keys and placeholders in all languages, with Swiss spelling and French spacing", () => {
    const keys = Object.keys(dict.de).sort();
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const l of ["fr", "it", "en"] as const) {
      expect(Object.keys(dict[l]).sort()).toEqual(keys);
      for (const k of keys) expect(ph(dict[l][k]!), `${l}:${k}`).toEqual(ph(dict.de[k]!));
    }
    for (const v of Object.values(dict.de)) expect(v).not.toContain("ß");
    for (const v of Object.values(dict.fr)) expect(v).not.toMatch(/ [?!;:»]|« /);
  });
});
