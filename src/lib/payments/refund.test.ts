import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { feeOpenCents, feePaidCents } from "@/modules/billing/types";
import { feeInvoiceSettlement, paymentDetailsJson, paymentReviewBadge, providerDetails, settlementDecision } from "./logic";
import { PayrexxProvider, refundableTransactionId } from "./payrexx";
import { onlineRefundableCents, refundableCents, refundBlock, refundedCents } from "./refund-rules";
import { SumUpProvider, sumUpTransactionId } from "./sumup";
import { PaymentError, RefundRejectedError } from "./types";
import { saferpayCaptureReference, WorldlineProvider } from "./worldline";

const paid = { status: "PAID", amountCents: 10_000 };

describe("Regeln", () => {
  it("zählt nur erledigte als erstattet, unklare aber gegen den Rest", () => {
    const refunds = [{ status: "DONE", amountCents: 3000 }, { status: "FAILED", amountCents: 5000 }, { status: "PENDING", amountCents: 1000 }];
    expect(refundedCents(refunds)).toBe(3000);
    expect(refundableCents(paid, refunds)).toBe(6000);
  });
  it("lässt nie mehr zurück als bezahlt", () => {
    expect(refundBlock(paid, [], 10_000)).toBeNull();
    expect(refundBlock(paid, [], 10_001)).toBe("amount");
    expect(refundBlock(paid, [{ status: "DONE", amountCents: 6000 }], 4001)).toBe("amount");
    for (const bad of [0, -5, 1.5, Number.NaN]) expect(refundBlock(paid, [], bad)).toBe("amount");
  });
  it("sperrt bei unklarer, von Hand vermerkter oder schon voller Rückerstattung", () => {
    expect(refundBlock(paid, [{ status: "PENDING", amountCents: 1 }], 100)).toBe("open");
    expect(refundBlock({ ...paid, bookingPaymentStatus: "REFUNDED" }, [], 100)).toBe("manual");
    expect(refundBlock({ status: "REFUNDED", amountCents: 100 }, [], 100)).toBe("notPaid");
    expect(refundBlock({ status: "PENDING", amountCents: 100 }, [], 100)).toBe("notPaid");
  });
  it("verbucht eine erstattete Zahlung nicht nochmals als bezahlt", () => {
    expect(settlementDecision({ status: "REFUNDED", amountCents: 100, currency: "CHF" }, { amountCents: 100, currency: "CHF" })).toBe("ALREADY_PAID");
  });
  it("Hinweis «Rückerstattung prüfen» verschwindet nach der Rückerstattung", () => {
    const detailsJson = paymentDetailsJson({ paymentIntent: "pi_1" }, { kind: "REFUND", note: "doppelt" });
    expect(paymentReviewBadge({ status: "PAID", detailsJson })?.label).toBe("Rückerstattung prüfen");
    expect(paymentReviewBadge({ status: "PAID", detailsJson, refundedCents: 100 })).toBeNull();
    expect(providerDetails(detailsJson)).toEqual({ paymentIntent: "pi_1" });
    expect(providerDetails(paymentDetailsJson({ a: 1 }))).toEqual({ a: 1 });
    expect(providerDetails("kaputt")).toBeNull();
  });
});

describe("Storno: was online zurückgehen kann", () => {
  const p = (amountCents: number, status = "PAID", refunds: { status: string; amountCents: number }[] = []) => ({ status, amountCents, refunds });
  it("zählt bezahlte Zahlungen abzüglich Erstattetem, unklare gar nicht", () => {
    expect(onlineRefundableCents([])).toBe(0);
    expect(onlineRefundableCents([p(3000), p(2000, "FAILED"), p(1000, "REFUNDED")])).toBe(3000);
    expect(onlineRefundableCents([p(3000, "PAID", [{ status: "DONE", amountCents: 1000 }, { status: "FAILED", amountCents: 500 }])])).toBe(2000);
    expect(onlineRefundableCents([p(3000, "PAID", [{ status: "PENDING", amountCents: 1000 }]), p(500)])).toBe(500);
  });
});

describe("Online-Zahlung bei Teilzahlungen", () => {
  const settle = (openCents: number, receivedCents: number) => feeInvoiceSettlement({ status: "OPEN" }, "Payrexx", { openCents, receivedCents });
  it("deckt, zu wenig, zu viel", () => {
    expect(settle(5000, 5000)).toEqual({ action: "MARK_PAID" });
    expect(settle(8000, 5000)).toEqual({ action: "PART" });
    expect(settle(3000, 5000)).toMatchObject({ action: "MARK_PAID", note: expect.stringContaining("Rückerstattung prüfen") as string });
  });
  it("offener und bezahlter Betrag", () => {
    expect(feeOpenCents({ status: "OPEN", amountCents: 100, paidCents: 40 })).toBe(60);
    expect(feeOpenCents({ status: "PAID", amountCents: 100, paidCents: 40 })).toBe(0);
    expect(feePaidCents({ status: "PAID", amountCents: 100, paidCents: 40 })).toBe(100);
    expect(feePaidCents({ status: "OPEN", amountCents: 100, paidCents: 40 })).toBe(40);
    expect(feePaidCents({ status: "CANCELLED", amountCents: 100, paidCents: 0 })).toBe(0);
  });
});

describe("Kennungen der Anbieter", () => {
  it("Payrexx: bestätigte oder teilweise erstattete Transaktion", () => {
    expect(refundableTransactionId({ invoices: [{ transactions: [{ id: 1, status: "declined" }, { id: 2, status: "confirmed" }] }] })).toBe("2");
    expect(refundableTransactionId({ invoices: [{ transactions: [{ id: 3, status: "partially-refunded" }] }] })).toBe("3");
    expect(refundableTransactionId({ invoices: [{ transactions: [{ id: 4, status: "refunded" }] }] })).toBeNull();
  });
  it("SumUp und Saferpay", () => {
    expect(sumUpTransactionId({ transactions: [{ id: "a", status: "FAILED" }, { id: "b", status: "SUCCESSFUL" }] })).toBe("b");
    expect(sumUpTransactionId(null)).toBeNull();
    expect(saferpayCaptureReference({ Id: "t", capture: { CaptureId: "c" } })).toEqual({ CaptureId: "c" });
    expect(saferpayCaptureReference({ Id: "t" })).toEqual({ TransactionId: "t" });
    expect(saferpayCaptureReference({})).toBeNull();
  });
});

describe("Aufträge an die Anbieter", () => {
  const calls: Array<{ url: string; method: string; body: string }> = [];
  let answers: Array<{ status: number; json: unknown } | Error> = [];
  beforeEach(() => {
    calls.length = 0;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), method: init?.method ?? "GET", body: String(init?.body ?? "") });
      const a = answers.shift();
      if (!a) throw new Error("unerwarteter Aufruf");
      if (a instanceof Error) throw a;
      return new Response(JSON.stringify(a.json), { status: a.status });
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const base = { currency: "CHF", idempotencyKey: "refund_1", amountCents: 2500 };

  const payrexx = new PayrexxProvider({ instance: "demo", apiSecret: "x" });
  const gateway = { status: 200, json: { status: "success", data: [{ id: 7, invoices: [{ transactions: [{ id: 99, status: "confirmed" }] }] }] } };
  it("Payrexx: Transaktion suchen, dann Betrag in Rappen", async () => {
    answers = [gateway, { status: 200, json: { status: "success", data: [{ id: 99 }] } }];
    await expect(payrexx.refund({ ...base, providerRef: "7", details: null })).resolves.toEqual({ ref: "99" });
    expect(calls[1]!.url).toContain("/Transaction/99/refund/?instance=demo");
    expect(calls[1]!.method).toBe("POST");
    expect(calls[1]!.body).toMatch(/^amount=2500&ApiSignature=/);
  });
  it("Payrexx: klare Ablehnung gegen unklaren Ausgang", async () => {
    answers = [gateway, { status: 200, json: { status: "error", message: "not refundable" } }];
    await expect(payrexx.refund({ ...base, providerRef: "7", details: null })).rejects.toBeInstanceOf(RefundRejectedError);
    for (const unclear of [{ status: 502, json: {} }, new TypeError("fetch failed")]) {
      answers = [gateway, unclear];
      const e = await payrexx.refund({ ...base, providerRef: "7", details: null }).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(Error);
      expect(e).not.toBeInstanceOf(RefundRejectedError);
    }
    // Schon beim Nachschauen gescheitert: sicher nichts beauftragt
    answers = [new TypeError("fetch failed")];
    await expect(payrexx.refund({ ...base, providerRef: "7", details: null })).rejects.toMatchObject({ name: "RefundRejectedError", unreachable: true });
    answers = [{ status: 200, json: { status: "error", message: "no gateway" } }];
    await expect(payrexx.refund({ ...base, providerRef: "7", details: null })).rejects.toMatchObject({ name: "RefundRejectedError", unreachable: false });
  });

  it("SumUp: Transaktion aus den gespeicherten Angaben, Betrag in Rappen", async () => {
    const sumup = new SumUpProvider({ apiKey: "k", merchantCode: "MC1" });
    answers = [{ status: 201, json: {} }];
    await expect(sumup.refund({ ...base, providerRef: "chk", details: { transactions: [{ id: "tx-1", status: "SUCCESSFUL" }] } })).resolves.toEqual({ ref: "tx-1" });
    expect(calls[0]).toMatchObject({ url: "https://api.sumup.com/v1.0/merchants/MC1/payments/tx-1/refunds", method: "POST", body: '{"amount":2500}' });
    answers = [{ status: 409, json: { detail: "not refundable" } }];
    await expect(sumup.refund({ ...base, providerRef: "chk", details: { transaction_id: "tx-1" } })).rejects.toThrow("SumUp: not refundable");
  });

  const saferpay = new WorldlineProvider({ customerId: "1", terminalId: "2", apiUsername: "u", apiPassword: "p" });
  it("Saferpay: erstatten und verbuchen", async () => {
    answers = [{ status: 200, json: { Transaction: { Id: "r1", Status: "AUTHORIZED" } } }, { status: 200, json: { Status: "CAPTURED" } }];
    await expect(saferpay.refund({ ...base, providerRef: "tok", details: { Id: "t", capture: { CaptureId: "c1" } } })).resolves.toEqual({ ref: "r1" });
    expect(JSON.parse(calls[0]!.body)).toMatchObject({ Refund: { Amount: { Value: "2500", CurrencyCode: "CHF" } }, CaptureReference: { CaptureId: "c1" } });
    expect(JSON.parse(calls[1]!.body)).toMatchObject({ TransactionReference: { TransactionId: "r1" } });
  });
  it("Saferpay: autorisiert, aber Verbuchen gescheitert = unklar", async () => {
    answers = [{ status: 200, json: { Transaction: { Id: "r1", Status: "AUTHORIZED" } } }, { status: 400, json: { ErrorName: "X" } }];
    const e = await saferpay.refund({ ...base, providerRef: "tok", details: { Id: "t" } }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(PaymentError);
    expect(e).not.toBeInstanceOf(RefundRejectedError);
  });
});
