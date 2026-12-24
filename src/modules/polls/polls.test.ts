import { describe, expect, it } from "vitest";
import { audienceRoles, canSeeResults, checkAnswers, closesAtOf, isPollClosed, leaders, parseChoiceOptions, parseDateOptions, tally } from "./types";

describe("Umfragen", () => {
  it("Antworten: leere weg, Doppelte und zu wenige abgelehnt", () => {
    expect(parseChoiceOptions([" Bern ", "", "Thun"])).toEqual({ ok: true, options: [{ label: "Bern", startsAt: null, allDay: false }, { label: "Thun", startsAt: null, allDay: false }] });
    expect(parseChoiceOptions(["Bern", "bern"]).ok).toBe(false);
    expect(parseChoiceOptions(["Bern"]).ok).toBe(false);
    expect(parseChoiceOptions([], 0)).toEqual({ ok: true, options: [] });
  });
  it("Termine: sortiert, Schweizer Zeit, ungültige abgelehnt", () => {
    const r = parseDateOptions(["2027-07-02", "2027-01-08", ""], ["", "19:00", ""]);
    expect(r.ok && r.options.map((o) => [o.startsAt!.toISOString(), o.allDay])).toEqual([["2027-01-08T18:00:00.000Z", false], ["2027-07-01T22:00:00.000Z", true]]);
    expect(parseDateOptions(["2027-02-30", "2027-01-08"], ["", ""]).ok).toBe(false);
    expect(parseDateOptions(["2027-01-08", "2027-01-08"], ["19:00", "19:00"]).ok).toBe(false);
    expect(parseDateOptions(["2027-01-08", "2027-01-08"], ["19:00", "20:00"]).ok).toBe(true);
  });
  it("Ende ohne Uhrzeit gilt bis zum Tagesende", () => {
    const at = closesAtOf("2027-01-08", undefined)!;
    expect(at.toISOString()).toBe("2027-01-08T22:59:00.000Z");
    expect(isPollClosed({ closesAt: at, closedAt: null }, new Date("2027-01-08T22:00:00Z"))).toBe(false);
    expect(isPollClosed({ closesAt: null, closedAt: at }, new Date(0))).toBe(true);
  });
  it("Stimmen prüfen", () => {
    const p = { kind: "CHOICE", multiple: false, optionIds: ["a", "b"] };
    expect(checkAnswers(p, [{ optionId: "a", value: "YES" }]).ok).toBe(true);
    expect(checkAnswers(p, []).ok).toBe(true);
    expect(checkAnswers(p, [{ optionId: "a", value: "YES" }, { optionId: "b", value: "YES" }]).ok).toBe(false);
    expect(checkAnswers({ ...p, multiple: true }, [{ optionId: "a", value: "YES" }, { optionId: "a", value: "YES" }]).ok).toBe(false);
    expect(checkAnswers(p, [{ optionId: "a", value: "NO" }]).ok).toBe(false);
    expect(checkAnswers(p, [{ optionId: "fremd", value: "YES" }]).ok).toBe(false);
    expect(checkAnswers({ ...p, kind: "DATE" }, [{ optionId: "a", value: "NO" }, { optionId: "b", value: "MAYBE" }]).ok).toBe(true);
  });
  it("Sichtbarkeit der Resultate", () => {
    const s = { voted: false, closed: false, manager: false };
    expect(canSeeResults("ALWAYS", s)).toBe(true);
    expect(canSeeResults("AFTER_VOTE", s)).toBe(false);
    expect(canSeeResults("AFTER_VOTE", { ...s, voted: true })).toBe(true);
    expect(canSeeResults("AFTER_CLOSE", { ...s, voted: true })).toBe(false);
    expect(canSeeResults("AFTER_CLOSE", { ...s, closed: true })).toBe(true);
    expect(canSeeResults("AFTER_CLOSE", { ...s, manager: true })).toBe(true);
  });
  it("Zielgruppe: Unbekanntes gilt als streng", () => {
    expect(audienceRoles("TRAINER")).toEqual(["OWNER", "ADMIN", "TRAINER"]);
    expect(audienceRoles("xyz")).toEqual(["OWNER", "ADMIN"]);
  });
  it("Führende: Termine mit Vielleicht als halber Stimme, Gleichstand zeigt beide", () => {
    const o = (id: string, ...v: string[]) => ({ id, tally: tally(v.map((value) => ({ value }))) });
    expect([...leaders([o("a", "YES", "NO"), o("b", "MAYBE", "MAYBE", "MAYBE")], "DATE")]).toEqual(["b"]);
    expect([...leaders([o("a", "YES"), o("b", "YES")], "CHOICE")]).toEqual(["a", "b"]);
    expect(leaders([o("a"), o("b", "NO")], "DATE").size).toBe(0);
  });
});
