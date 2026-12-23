import { describe, expect, it } from "vitest";
import { dateSpan, groupBy, guestNameKey, isPlaceholderGuest, planGuestAssign } from "./guest-assign";

const c = (id: string, matchId: string, isOfficial = false) => ({ id, matchId, isOfficial });
const ids = (r: ReturnType<typeof planGuestAssign>) => ({ assign: r.assign.map((x) => x.id), skipped: r.skipped.map((s) => `${s.item.id}:${s.reason}`) });

describe("Gäste zuordnen", () => {
  it("vergleicht Namen ohne Gross-/Kleinschreibung und Leerzeichen, aber mit Akzenten", () => {
    expect(guestNameKey("  Max   MUSTER ")).toBe(guestNameKey("max muster"));
    expect(guestNameKey("René")).not.toBe(guestNameKey("Rene"));
    expect(guestNameKey("Rene\u0301")).toBe(guestNameKey("René"));
  });

  it("Vorgabenamen gelten in allen Sprachen als nicht eindeutig", () => {
    for (const n of ["Gast", "gast ", "Invité", "Ospite", "Guest", "", null]) expect(isPlaceholderGuest(n), String(n)).toBe(true);
    expect(isPlaceholderGuest("Gast Meier")).toBe(false);
  });

  it("überspringt Durchgänge des Mitglieds, amtliche und mehrdeutige Resultate", () => {
    const list = [c("a", "m1"), c("b", "m2"), c("d", "m3", true), c("e", "m4"), c("f", "m4")];
    expect(ids(planGuestAssign(list, { memberMatchIds: new Set(["m2"]), canVerify: false }))).toEqual({ assign: ["a"], skipped: ["b:member", "d:official", "e:ambiguous", "f:ambiguous"] });
    expect(ids(planGuestAssign(list.slice(0, 4), { memberMatchIds: new Set(), canVerify: true }))).toEqual({ assign: ["a", "b", "d", "e"], skipped: [] });
  });

  it("gruppiert in stabiler Reihenfolge und bestimmt den Zeitraum", () => {
    expect(groupBy(["b1", "a1", "b2"], (s) => s[0]!)).toEqual([{ key: "b", rows: ["b1", "b2"] }, { key: "a", rows: ["a1"] }]);
    expect(dateSpan([])).toBeNull();
    expect(dateSpan([new Date(5), new Date(1), new Date(3)])).toEqual({ from: new Date(1), to: new Date(5) });
  });
});
