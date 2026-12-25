import { describe, expect, it } from "vitest";
import { buildJournal, type JournalDocument } from "./journal";
import { DEFAULT_ACCOUNTS } from "./types";

const at = new Date("2026-05-10T10:00:00Z");
const doc = (o: Partial<{ source: "ONLINE" | "CASH"; amountCents: number; back: number }>): JournalDocument => ({
  type: "payment", source: o.source ?? "ONLINE", id: "p1", number: "ONL-1", kind: "event", label: "Anlass Schnuppertag 09.05.2026",
  payment: { id: "p1", provider: o.source === "CASH" ? "CASH" : "PAYREXX", amountCents: o.amountCents ?? 4000, currency: "CHF", paidAt: at, refundedAt: null, refunds: o.back ? [{ amountCents: o.back, at }] : [] },
});
const lines = (d: JournalDocument) => buildJournal([d], DEFAULT_ACCOUNTS, { from: "2026-05-01", to: "2026-05-31" }).map((e) => [e.debit, e.credit, e.amountCents, e.kind]);

describe("Journal: Anlässe ohne Konto", () => {
  it("online auf Bank, bar auf Kasse, Ertrag Anlässe", () => {
    expect(lines(doc({}))).toEqual([["1020", "3500", 4000, "event"]]);
    expect(lines(doc({ source: "CASH" }))).toEqual([["1000", "3500", 4000, "event"]]);
  });
  it("Rückgabe umgekehrt, auch als eigene Bargeldzeile ohne Eingang", () => {
    expect(lines(doc({ back: 1500 }))).toEqual([["1020", "3500", 4000, "event"], ["3500", "1020", 1500, "event"]]);
    expect(lines(doc({ source: "CASH", amountCents: 0, back: 4000 }))).toEqual([["3500", "1000", 4000, "event"]]);
  });
});
