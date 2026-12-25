import { describe, expect, it } from "vitest";
import { getT } from "../../lib/i18n/core";
import { zurichToUtc } from "../../lib/time";
import { applyPriceFactor } from "../sharing/logic";
import { quotePrice, quoteWithRules } from "./pricing";
import { applyPriceRuleCents, describeRule, findPriceRule, moveInOrder, parseAmount, parseRuleInput, ruleMatches, ruleMode, RULE_AUDIENCES, weekdayRangesLabel, type Booker, type PriceRule, type RuleInput } from "./price-rules";

const rule = (r: Partial<PriceRule> = {}): PriceRule => ({
  id: "r1", name: "Regel", resourceId: null, audience: "ALL", weekdays: null, startTime: null, endTime: null, kind: "PERCENT", value: 50, isActive: true, sortOrder: 0, ...r,
});
const member = (status: string | null): Booker => ({ kind: "MEMBER", status });
const partner: Booker = { kind: "PARTNER" };
/** 2026-11-02 ist ein Montag (Winterzeit), 2026-07-05 ein Sonntag (Sommerzeit). */
const at = (date: string, time: string, booker: Booker = member("ACTIVE"), resourceId = "A") => ({ resourceId, startsAt: zurichToUtc(date, time), booker });
const MON = "2026-11-02";
const none = { lastMinuteDiscountPercent: 0, lastMinuteWindowHours: 24 };
const past = new Date("2026-01-01T00:00:00Z");

describe("ruleMatches", () => {
  it("Ressource und ausgeschaltete Regeln", () => {
    expect(ruleMatches(rule({ resourceId: "A" }), at(MON, "10:00"))).toBe(true);
    expect(ruleMatches(rule({ resourceId: "B" }), at(MON, "10:00"))).toBe(false);
    expect(ruleMatches(rule({ isActive: false }), at(MON, "10:00"))).toBe(false);
  });

  it("wer bucht", () => {
    const m = (audience: string, booker: Booker) => ruleMatches(rule({ audience }), at(MON, "10:00", booker));
    for (const b of [member("ACTIVE"), member("JUNIOR"), member(null), partner]) expect(m("ALL", b)).toBe(true);
    expect(m("MEMBERS", member("PASSIVE"))).toBe(true);
    expect(m("MEMBERS", member(null))).toBe(false);
    expect(m("MEMBERS", partner)).toBe(false);
    expect(m("PARTNERS", partner)).toBe(true);
    expect(m("PARTNERS", member("ACTIVE"))).toBe(false);
    expect(m("JUNIOR", member("JUNIOR"))).toBe(true);
    expect(m("JUNIOR", member("ACTIVE"))).toBe(false);
    expect(m("JUNIOR", partner)).toBe(false);
    // Unbekannte Werte treffen nie.
    expect(m("LEFT", member("LEFT"))).toBe(false);
  });

  it("Beginn in Schweizer Zeit: ab inklusive, bis exklusive", () => {
    const r = rule({ startTime: "08:00", endTime: "17:00" });
    expect(ruleMatches(r, at(MON, "07:59"))).toBe(false);
    expect(ruleMatches(r, at(MON, "08:00"))).toBe(true);
    expect(ruleMatches(r, at(MON, "16:59"))).toBe(true);
    expect(ruleMatches(r, at(MON, "17:00"))).toBe(false);
    // Sommerzeit: 08:00 Schweizer Zeit ist 06:00 UTC.
    expect(ruleMatches(r, at("2026-07-05", "08:00"))).toBe(true);
    expect(ruleMatches(rule({ endTime: "17:00" }), at(MON, "00:00"))).toBe(true);
  });

  it("24:00 als Ende schliesst den letzten Beginn ein", () => {
    const r = rule({ startTime: "22:00", endTime: "24:00" });
    expect(ruleMatches(r, at(MON, "23:55"))).toBe(true);
    expect(ruleMatches(r, at("2026-11-03", "00:00"))).toBe(false);
  });

  it("Wochentage nach Schweizer Kalendertag", () => {
    expect(ruleMatches(rule({ weekdays: "1,2,3,4,5" }), at(MON, "00:15"))).toBe(true); // 23:15 UTC am Sonntag
    expect(ruleMatches(rule({ weekdays: "7" }), at(MON, "00:15"))).toBe(false);
    expect(ruleMatches(rule({ weekdays: "7" }), at("2026-07-05", "10:00"))).toBe(true);
  });
});

describe("findPriceRule", () => {
  it("nimmt die erste passende Regel nach sortOrder, unabhängig von der Listenreihenfolge", () => {
    const rules = [rule({ id: "alle", sortOrder: 3 }), rule({ id: "junior", audience: "JUNIOR", sortOrder: 1 }), rule({ id: "aus", isActive: false, sortOrder: 0 })];
    expect(findPriceRule(rules, at(MON, "10:00", member("JUNIOR")))?.id).toBe("junior");
    expect(findPriceRule(rules, at(MON, "10:00"))?.id).toBe("alle");
    expect(findPriceRule([], at(MON, "10:00"))).toBeNull();
  });
});

describe("applyPriceRuleCents", () => {
  it("Prozent auf ganze Rappen, Festpreis ersetzt den Grundpreis, nie negativ", () => {
    expect(applyPriceRuleCents(1800, { kind: "PERCENT", value: 50 })).toBe(900);
    expect(applyPriceRuleCents(1999, { kind: "PERCENT", value: 33 })).toBe(660);
    expect(applyPriceRuleCents(1800, { kind: "PERCENT", value: 0 })).toBe(0);
    expect(applyPriceRuleCents(1800, { kind: "PERCENT", value: 150 })).toBe(2700);
    expect(applyPriceRuleCents(1800, { kind: "FIXED", value: 500 })).toBe(500);
    expect(applyPriceRuleCents(0, { kind: "FIXED", value: 500 })).toBe(500);
    expect(applyPriceRuleCents(1800, { kind: "FIXED", value: -5 })).toBe(0);
    expect(applyPriceRuleCents(1800, { kind: "PERCENT", value: -50 })).toBe(0);
    expect(applyPriceRuleCents(1800, { kind: "PERCENT", value: Number.NaN })).toBe(1800);
  });
});

describe("quoteWithRules", () => {
  const option = { minutes: 60, priceCents: 1800 };
  const half = rule({ name: "Halb" });

  it("ohne passende Regel genau der bisherige Preis", () => {
    const ctx = { ...at(MON, "10:00"), persons: 1 };
    expect(quoteWithRules(option, ctx, none, [rule({ audience: "PARTNERS" })], past)).toEqual(quotePrice(option, ctx.startsAt, none, 1, past));
    expect(quoteWithRules(option, ctx, none, [], past)).toMatchObject({ listPriceCents: 1800, basePriceCents: 1800, priceRuleLabel: null });
  });

  it("Regel, dann Spontan-Rabatt, dann Partnertarif", () => {
    const ctx = { ...at(MON, "10:00", partner), persons: 1 };
    const now = new Date(ctx.startsAt.getTime() - 3_600_000);
    const q = quoteWithRules(option, ctx, { lastMinuteDiscountPercent: 20, lastMinuteWindowHours: 24 }, [half], now);
    expect(q).toMatchObject({ listPriceCents: 1800, basePriceCents: 900, discountCents: 180, totalCents: 720, priceRuleLabel: "Halb" });
    expect(applyPriceFactor(q, 120)).toMatchObject({ listPriceCents: 2160, basePriceCents: 1080, discountCents: 215, totalCents: 865, priceRuleLabel: "Halb" });
    expect(applyPriceFactor(q, 100)).toBe(q);
  });

  it("gratis: kein Rabatt, Total 0", () => {
    const ctx = { ...at(MON, "10:00", member("JUNIOR")), persons: 1 };
    const q = quoteWithRules(option, ctx, { lastMinuteDiscountPercent: 20, lastMinuteWindowHours: 24 }, [rule({ name: "Junioren gratis", audience: "JUNIOR", value: 0 })], new Date(ctx.startsAt.getTime() - 3_600_000));
    expect(q).toMatchObject({ basePriceCents: 0, discountCents: 0, discountReason: null, totalCents: 0, priceRuleLabel: "Junioren gratis" });
  });

  it("Personen- und Pauschalpreise folgen derselben Regel", () => {
    const opt = { minutes: 60, priceCents: 1000, flatFromPersons: 4, flatPriceCents: 3000 };
    const settings = { ...none, personPricing: true };
    const q3 = quoteWithRules(opt, { ...at(MON, "10:00"), persons: 3 }, settings, [half], past);
    expect(q3).toMatchObject({ basePriceCents: 1500, isFlatRate: false, detail: null });
    const flat = quoteWithRules(opt, { ...at(MON, "10:00"), persons: 5 }, settings, [half], past);
    expect(flat).toMatchObject({ listPriceCents: 3000, basePriceCents: 1500, isFlatRate: true });
    expect(quoteWithRules(opt, { ...at(MON, "10:00"), persons: 5 }, settings, [rule({ kind: "FIXED", value: 700 })], past).totalCents).toBe(700);
  });
});

describe("moveInOrder", () => {
  it("verschiebt um eine Stelle und bleibt am Rand stehen", () => {
    expect(moveInOrder(["a", "b", "c"], "c", "up")).toEqual(["a", "c", "b"]);
    expect(moveInOrder(["a", "b", "c"], "a", "down")).toEqual(["b", "a", "c"]);
    expect(moveInOrder(["a", "b"], "a", "up")).toEqual(["a", "b"]);
    expect(moveInOrder(["a", "b"], "b", "down")).toEqual(["a", "b"]);
    expect(moveInOrder(["a", "b"], "x", "up")).toEqual(["a", "b"]);
  });
});

describe("parseRuleInput", () => {
  const input = (r: Partial<RuleInput> = {}): RuleInput => ({ name: "Test", audience: "ALL", resourceId: null, weekdays: [], startTime: null, endTime: null, isActive: true, mode: "PERCENT", percent: "50", amount: "", ...r });
  const data = (r: Partial<RuleInput>) => {
    const p = parseRuleInput(input(r));
    if (!p.ok) throw new Error(p.error);
    return p.data;
  };
  const error = (r: Partial<RuleInput>) => {
    const p = parseRuleInput(input(r));
    return p.ok ? null : p.error;
  };

  it("vereinheitlicht Tage und Zeiten", () => {
    expect(data({ weekdays: [5, 1, 1] }).weekdays).toBe("1,5");
    expect(data({ weekdays: [1, 2, 3, 4, 5, 6, 7] }).weekdays).toBeNull();
    expect(data({ startTime: "08:00", endTime: "17:00" })).toMatchObject({ startTime: "08:00", endTime: "17:00" });
    expect(data({ startTime: "00:00", endTime: "24:00" })).toMatchObject({ startTime: null, endTime: null });
    expect(data({ startTime: "00:01", endTime: "23:59" })).toMatchObject({ startTime: null, endTime: null });
    expect(data({ startTime: "18:00" })).toMatchObject({ startTime: "18:00", endTime: null });
  });

  it("Preisart", () => {
    expect(data({ mode: "FREE" })).toMatchObject({ kind: "PERCENT", value: 0 });
    expect(data({ percent: "150 %" })).toMatchObject({ kind: "PERCENT", value: 150 });
    expect(data({ mode: "FIXED", amount: "CHF 1'200.–" })).toMatchObject({ kind: "FIXED", value: 120000 });
    expect(ruleMode({ kind: "FIXED", value: 0 })).toBe("FREE");
  });

  it("weist Ungültiges mit vorhandenem Wörterbuch-Schlüssel ab", () => {
    const cases: Array<[Partial<RuleInput>, string]> = [
      [{ name: " x " }, "name"], [{ audience: "LEFT" }, "invalid"], [{ weekdays: [0] }, "invalid"], [{ weekdays: [Number.NaN] }, "invalid"],
      [{ startTime: "24:00" }, "time"], [{ endTime: "25:00" }, "time"], [{ startTime: "22:00", endTime: "02:00" }, "timeOrder"], [{ startTime: "08:00", endTime: "08:00" }, "timeOrder"],
      [{ percent: "" }, "percent"], [{ percent: "12.5" }, "percent"], [{ percent: "-5" }, "percent"], [{ percent: "501" }, "percent"],
      [{ mode: "FIXED", amount: "abc" }, "amount"], [{ mode: "FIXED", amount: "" }, "amount"], [{ mode: "FIXED", amount: "-5" }, "amount"], [{ mode: "X" }, "invalid"],
    ];
    for (const [r, key] of cases) {
      expect(error(r), JSON.stringify(r)).toBe(`bookings.rules.err.${key}`);
      expect(getT("de")(`bookings.rules.err.${key}`)).not.toContain("bookings.rules");
    }
  });

  it("parseAmount", () => {
    expect(parseAmount("15,5")).toBe(1550);
    expect(parseAmount("15.–")).toBe(1500);
    expect(parseAmount("1.234")).toBeNull();
    expect(parseAmount("9999999")).toBeNull();
  });
});

describe("Personen ohne Konto", () => {
  it("bekommen nur Regeln für «Alle» und «Personen ohne Konto»", () => {
    const hits = (booker: Booker) => RULE_AUDIENCES.filter((audience) => ruleMatches(rule({ audience }), at(MON, "10:00", booker)));
    expect(hits({ kind: "GUEST" })).toEqual(["ALL", "GUESTS"]);
    expect(hits(partner)).toEqual(["ALL", "PARTNERS"]);
    expect(hits(member("ACTIVE"))).not.toContain("GUESTS");
  });
});

describe("describeRule", () => {
  const say = (r: Partial<PriceRule>, locale: "de" | "fr" | "it" | "en" = "de", resourceName: string | null = null) => describeRule(rule(r), { t: getT(locale), locale, currency: "CHF", resourceName });

  it("beschreibt die Regel in Alltagssprache", () => {
    expect(say({ audience: "JUNIOR", weekdays: "1,2,3,4,5", startTime: "08:00", endTime: "17:00" })).toBe("Junioren, Mo–Fr 08:00–17:00: 50\u00a0% des Grundpreises");
    expect(say({ value: 0 })).toBe("Alle: gratis");
    expect(say({ audience: "PARTNERS", weekdays: "6,7", startTime: "18:00", kind: "FIXED", value: 2500 }, "de", "25 m Stand")).toBe("Mitglieder von Partnervereinen, 25 m Stand, Sa, So ab 18:00: CHF 25.00 pro Buchung");
    expect(say({ endTime: "12:00", value: 100 })).toBe("Alle, bis 12:00: normaler Grundpreis");
  });

  it("in allen Sprachen ohne offene Platzhalter oder Schlüssel", () => {
    for (const l of ["fr", "it", "en"] as const) {
      const s = say({ audience: "JUNIOR", weekdays: "1,2,3", startTime: "08:00" }, l);
      expect(s).not.toMatch(/[{}]|bookings\./);
      expect(s).toContain("50");
    }
  });

  it("fasst Tage in Folge zusammen", () => {
    expect(weekdayRangesLabel("1,2,3,5", "de")).toBe("Mo–Mi, Fr");
    expect(weekdayRangesLabel("1,2,4,5,6,7", "de")).toBe("Mo, Di, Do–So");
  });
});
