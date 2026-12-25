import { describe, expect, it } from "vitest";
import { applyFeeRules, NO_FEE_RULES, type FeeRules } from "./fee-rules";
import { planFeeInvoices, type FeeCandidate } from "./fee-run-plan";

const c = (id: string, over: Partial<FeeCandidate> = {}): FeeCandidate => ({
  membershipId: `m-${id}`, userId: `u-${id}`, name: id, email: "", address: null, status: "ACTIVE",
  categoryId: "cat", categoryName: "Aktiv", amountCents: 12000, householdId: "h1", invoices: [], ...over,
});
const rules = (over: Partial<FeeRules>): FeeRules => ({ ...NO_FEE_RULES, ...over });
const amounts = (list: FeeCandidate[]) => Object.fromEntries(list.map((m) => [m.name, m.amountCents]));
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const households = [{ id: "h1", name: "Familie Muster", payerUserId: "u-Vater" }];

describe("Familienrabatt", () => {
  const family = [c("Kind", { amountCents: 4000 }), c("Mutter"), c("Vater"), c("Solo", { householdId: null })];

  it("ohne Regeln bleibt alles, wie es ist", () => {
    expect(applyFeeRules(family, NO_FEE_RULES, 2026)).toBe(family);
  });

  it("ab der zweiten Person, der höchste Beitrag bleibt voll", () => {
    expect(amounts(applyFeeRules(family, rules({ familyDiscountPercent: 50 }), 2026))).toEqual({ Kind: 2000, Mutter: 12000, Vater: 6000, Solo: 12000 });
    expect(amounts(applyFeeRules(family, rules({ familyDiscountPercent: 50, familyDiscountFrom: 3 }), 2026))).toEqual({ Kind: 2000, Mutter: 12000, Vater: 12000, Solo: 12000 });
  });

  it("Höchstbetrag pro Familie, auch zusammen mit Prozenten", () => {
    expect(amounts(applyFeeRules(family, rules({ familyMaxCents: 20000 }), 2026))).toEqual({ Kind: 0, Mutter: 12000, Vater: 8000, Solo: 12000 });
    expect(amounts(applyFeeRules(family, rules({ familyMaxCents: 19000, familyDiscountPercent: 50 }), 2026))).toEqual({ Kind: 1000, Mutter: 12000, Vater: 6000, Solo: 12000 });
  });

  it("eine einzelne Person im Haushalt bekommt nichts abgezogen", () => {
    expect(amounts(applyFeeRules([c("Vater")], rules({ familyMaxCents: 5000, familyDiscountPercent: 50, familyDiscountFrom: 1 }), 2026))).toEqual({ Vater: 12000 });
  });

  it("wer schon eine Rechnung hat, zählt mit; Ausgetretene ohne Rechnung und Beiträge von null nicht", () => {
    const r = rules({ familyDiscountPercent: 50 });
    expect(amounts(applyFeeRules([c("Vater", { invoices: [{ categoryName: "Aktiv" }] }), c("Kind", { amountCents: 4000 })], r, 2026)).Kind).toBe(2000);
    expect(amounts(applyFeeRules([c("Vater", { status: "LEFT" }), c("Kind", { amountCents: 4000 })], r, 2026)).Kind).toBe(4000);
    expect(amounts(applyFeeRules([c("Vater", { status: "PENDING" }), c("Mutter", { amountCents: null }), c("Kind", { amountCents: 4000 })], r, 2026)).Kind).toBe(4000);
  });

  it("steht auf der Rechnung, zusammen und einzeln", () => {
    const list = applyFeeRules(family, rules({ familyDiscountPercent: 50 }), 2026);
    const together = planFeeInvoices(list, households, true).find((p) => p.covers)!;
    expect(together).toMatchObject({ amountCents: 20000, id: "m-Vater", detail: expect.stringMatching(/^Familienrabatt CHF\s80.00$/) });
    const single = planFeeInvoices(list, [], false);
    expect(single.map((s) => [s.name, s.amountCents, s.detail?.replace(/\s/g, " ") ?? null])).toEqual([["Kind", 2000, "Familienrabatt CHF 20.00"], ["Mutter", 12000, null], ["Vater", 6000, "Familienrabatt CHF 60.00"], ["Solo", 12000, null]]);
  });
});

describe("Höchstbetrag und Abdeckung", () => {
  it("wer auf null kommt, steht trotzdem auf der Familienrechnung", () => {
    const list = applyFeeRules([c("Kind", { amountCents: 4000 }), c("Vater")], rules({ familyMaxCents: 12000 }), 2026);
    const [inv] = planFeeInvoices(list, households, true);
    expect(inv).toMatchObject({ amountCents: 12000, categoryName: "Familie Muster (2 Mitglieder)" });
    expect(inv!.covers!.map((x) => x.name)).toEqual(["Kind", "Vater"]);
    expect(planFeeInvoices(applyFeeRules([c("Vater"), c("Kind")], rules({ familyMaxCents: 0 }), 2026), households, true)).toEqual([]);
  });
});

describe("Anteilige Beiträge", () => {
  const solo = (o: Partial<FeeCandidate>) => c("Solo", { householdId: null, ...o });

  it("Eintritt und Austritt getrennt einschaltbar, angebrochene Monate zählen voll", () => {
    const m = solo({ joinedAt: d("2026-03-20"), leftAt: d("2026-08-01") });
    const one = (r: Partial<FeeRules>) => applyFeeRules([m], rules(r), 2026)[0]!;
    expect(one({ proRataJoin: true })).toMatchObject({ amountCents: 10000, months: 10 });
    expect(one({ proRataLeave: true })).toMatchObject({ amountCents: 8000, months: 8 });
    expect(one({ proRataJoin: true, proRataLeave: true })).toMatchObject({ amountCents: 6000, months: 6 });
    expect(one({ familyDiscountPercent: 10 })).toMatchObject({ amountCents: 12000 });
  });

  it("volles Jahr bleibt unverändert, vor dem Jahr ausgetreten ergibt null", () => {
    const r = rules({ proRataJoin: true, proRataLeave: true });
    expect(applyFeeRules([solo({ joinedAt: d("2020-05-01"), leftAt: d("2026-12-31") })], r, 2026)[0]!.months).toBeUndefined();
    expect(applyFeeRules([solo({ leftAt: d("2025-11-30") })], r, 2026)[0]!.amountCents).toBe(0);
  });

  it("rundet auf fünf Rappen und kommt vor dem Rabatt", () => {
    expect(applyFeeRules([solo({ amountCents: 5000, joinedAt: d("2026-06-01") })], rules({ proRataJoin: true }), 2026)[0]!.amountCents).toBe(2915);
    const list = applyFeeRules([c("Vater"), c("Kind", { amountCents: 6000, joinedAt: d("2026-07-01") })], rules({ proRataJoin: true, familyDiscountPercent: 50 }), 2026);
    expect(amounts(list)).toEqual({ Vater: 12000, Kind: 1500 });
    expect(planFeeInvoices(list, households, true)[0]).toMatchObject({ amountCents: 13500, detail: expect.stringMatching(/^Kind: 6 von 12 Monaten · Familienrabatt CHF\s15.00$/) });
  });

  it("neu berechnen: Ausgetretene nur mit include, andere Mitglieder bleiben aussen vor", () => {
    const list = [solo({ status: "LEFT", leftAt: d("2026-06-30") }), c("Vater")];
    const only = new Set(["m-Solo"]);
    const r = applyFeeRules(list, rules({ proRataLeave: true }), 2026, only);
    expect(planFeeInvoices(r, households, true)).toHaveLength(1);
    expect(planFeeInvoices(r, households, true, "de", { only, include: only })).toMatchObject([{ id: "m-Solo", amountCents: 6000, detail: "6 von 12 Monaten" }]);
  });
});
