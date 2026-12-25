import { describe, expect, it } from "vitest";
import { guestBalance, parseGuestPrice, planGuestRefund, type GuestMoney } from "./guest-payment";

const pay = (amountCents: number, refunded = 0, status = "PAID") => ({ id: `p${amountCents}`, status, amountCents, refundedCents: refunded, refunds: refunded ? [{ status: "DONE", amountCents: refunded }] : [] });
const guest = (o: Partial<GuestMoney> = {}): GuestMoney => ({ status: "CONFIRMED", persons: 2, unitPriceCents: 2000, payments: [], cash: [], ...o });

describe("parseGuestPrice", () => {
  it("liest Beträge, leer und 0 heissen gratis", () => {
    expect(["20", "20.5", "12,50", "1'200.00", "", undefined, "0", "0.00"].map(parseGuestPrice)).toEqual([2000, 2050, 1250, 120000, null, null, null, null]);
  });
  it("lehnt Unsinn ab", () => {
    expect(["abc", "-5", "20.505", "10001", "1e3", "20 CHF"].map(parseGuestPrice)).toEqual(Array(6).fill(undefined));
  });
});

describe("guestBalance", () => {
  it("offen, teilweise und ganz bezahlt", () => {
    expect(guestBalance(guest(), false)).toMatchObject({ dueCents: 4000, openCents: 4000, surplusCents: 0 });
    expect(guestBalance(guest({ cash: [{ amountCents: 1000 }] }), false)).toMatchObject({ paidCents: 1000, openCents: 3000 });
    expect(guestBalance(guest({ payments: [pay(4000)] }), false)).toMatchObject({ openCents: 0, surplusCents: 0 });
  });
  it("laufende und abgelehnte Zahlungen zählen nicht", () => {
    expect(guestBalance(guest({ payments: [pay(4000, 0, "PENDING"), pay(4000, 0, "FAILED")] }), false).openCents).toBe(4000);
  });
  it("gratis und Warteliste: nichts geschuldet", () => {
    expect(guestBalance(guest({ unitPriceCents: null }), false).dueCents).toBe(0);
    expect(guestBalance(guest({ status: "WAITING" }), false).openCents).toBe(0);
  });
  it("abgemeldet, abgesagt oder weniger Personen: Geld zurück, zuerst online", () => {
    const g = guest({ payments: [pay(3000)], cash: [{ amountCents: 1000 }] });
    expect(guestBalance({ ...g, status: "CANCELLED" }, false)).toMatchObject({ surplusCents: 4000, surplusOnlineCents: 3000, surplusCashCents: 1000 });
    expect(guestBalance(g, true).surplusCents).toBe(4000);
    expect(guestBalance({ ...g, persons: 1 }, false)).toMatchObject({ surplusCents: 2000, surplusOnlineCents: 2000, surplusCashCents: 0 });
  });
  it("nach der Rückgabe ist alles ausgeglichen", () => {
    expect(guestBalance(guest({ status: "CANCELLED", payments: [pay(4000, 4000, "REFUNDED")], cash: [{ amountCents: 500 }, { amountCents: -500 }] }), false)).toMatchObject({ paidCents: 0, surplusCents: 0 });
  });
});

describe("planGuestRefund", () => {
  it("verteilt auf mehrere Zahlungen und lässt unklare aus", () => {
    expect(planGuestRefund([pay(2000), pay(3000)], 4000)).toEqual([{ paymentId: "p2000", amountCents: 2000 }, { paymentId: "p3000", amountCents: 2000 }]);
    expect(planGuestRefund([{ ...pay(2000), refunds: [{ status: "PENDING", amountCents: 500 }] }, pay(3000)], 2000)).toEqual([{ paymentId: "p3000", amountCents: 2000 }]);
    expect(planGuestRefund([pay(2000, 1500)], 2000)).toEqual([{ paymentId: "p2000", amountCents: 500 }]);
  });
});
