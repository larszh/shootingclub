import { describe, expect, it } from "vitest";
import { canPromote, pickFromWaitlist, sortWaitlist, waitlistPosition } from "./waitlist";

const at = (min: number) => new Date(Date.UTC(2027, 0, 10, 10, min));
const e = (key: string, persons: number, min: number) => ({ key, persons, since: at(min) });
const keys = (l: Array<{ key: string }>) => l.map((x) => x.key);

describe("Warteliste", () => {
  it("rückt der Reihe nach nach", () => {
    expect(keys(pickFromWaitlist(2, [e("c", 1, 3), e("a", 1, 1), e("b", 1, 2)]))).toEqual(["a", "b"]);
  });
  it("überspringt Gruppen, für die es nicht reicht, und füllt auf", () => {
    expect(keys(pickFromWaitlist(2, [e("gruppe", 3, 1), e("b", 1, 2), e("c", 2, 3), e("d", 1, 4)]))).toEqual(["b", "d"]);
  });
  it("ohne freien Platz niemand, ohne Begrenzung alle", () => {
    const list = [e("a", 1, 1), e("b", 4, 2)];
    expect(pickFromWaitlist(0, list)).toEqual([]);
    expect(pickFromWaitlist(-2, list)).toEqual([]);
    expect(keys(pickFromWaitlist(null, list))).toEqual(["a", "b"]);
  });
  it("gleiche Zeit: feste Reihenfolge, Eingabe bleibt unverändert", () => {
    const list = [e("b", 1, 1), e("a", 1, 1)];
    expect(keys(sortWaitlist(list))).toEqual(["a", "b"]);
    expect(keys(list)).toEqual(["b", "a"]);
    expect(waitlistPosition(list, "b")).toBe(2);
    expect(waitlistPosition(list, "x")).toBeNull();
  });
  it("bis zum Beginn, nicht bei Absage oder ohne Anmeldung", () => {
    const ev = { isCancelled: false, rsvpEnabled: true, startsAt: at(30) };
    expect(canPromote(ev, at(29))).toBe(true);
    expect(canPromote(ev, at(30))).toBe(false);
    expect(canPromote({ ...ev, isCancelled: true }, at(1))).toBe(false);
    expect(canPromote({ ...ev, rsvpEnabled: false }, at(1))).toBe(false);
  });
});
