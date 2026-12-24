import { describe, expect, it } from "vitest";
import { setupProgress, setupSteps, type SetupFacts } from "./steps";

const empty: SetupFacts = { hasBrand: false, hasContact: false, members: 1, admins: 1, openInvitations: 0, events: 0, resources: 0, billingProfile: false, feeCategories: 0, ammoProducts: 0, kioskProducts: 0, rangeRules: false, federalDeadlines: false, matches: 0, hasWidget: false };

describe("Startassistent", () => {
  it("zeigt nur Schritte eingeschalteter Module, Rechnungsprofil nur einmal", () => {
    expect(setupSteps(empty, () => false).map((s) => s.key)).toEqual(["brand", "contact", "members", "deputy", "widget"]);
    expect(setupSteps(empty, (k) => k === "ammo" || k === "billing").filter((s) => s.key === "billing")).toHaveLength(1);
  });
  it("freiwillige Schritte zählen nicht zum Fortschritt", () => {
    const f = { ...empty, hasBrand: true, hasContact: true, openInvitations: 1 };
    expect(setupProgress(setupSteps(f, () => false))).toMatchObject({ done: 3, total: 3, complete: true, next: [] });
  });
  it("nächste Schritte in empfohlener Reihenfolge", () => {
    expect(setupProgress(setupSteps({ ...empty, hasBrand: true }, (k) => k === "events")).next.map((s) => s.key)).toEqual(["contact", "members", "events"]);
  });
});
