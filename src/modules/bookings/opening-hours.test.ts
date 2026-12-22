import { describe, expect, it } from "vitest";
import { computeSlots } from "./availability";
import { isFullDay, normalizeRange } from "./opening-hours";
import { openingHoursSchema, type OpeningHours } from "./types";
import { checkOccurrence, seriesOccurrences, validatePattern } from "./series";

const everyDay = (from: string, to: string): OpeningHours => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), [[from, to] as [string, string]]]));

describe("normalizeRange", () => {
  it("setzt Behelfszeiten auf die gemeinte Zeit", () => {
    expect(normalizeRange(["00:01", "23:59"])).toEqual(["00:00", "24:00"]);
    expect(normalizeRange(["08:01", "21:59"])).toEqual(["08:00", "22:00"]);
  });
  it("lässt andere Zeiten unverändert", () => {
    for (const r of [["17:15", "20:45"], ["08:07", "12:03"], ["00:00", "24:00"]] as Array<[string, string]>) expect(normalizeRange(r)).toEqual(r);
  });
});

describe("openingHoursSchema", () => {
  it("rundet bereits gespeicherte Zeiten beim Lesen", () => {
    const r = openingHoursSchema.parse({ "1": [["00:01", "23:59"]], "2": [] });
    expect(isFullDay(r["1"])).toBe(true);
    expect(isFullDay(r["2"])).toBe(false);
  });
  it("erlaubt 24:00 nur als Ende", () => {
    expect(openingHoursSchema.safeParse({ "1": [["08:00", "24:00"]] }).success).toBe(true);
    expect(openingHoursSchema.safeParse({ "1": [["24:00", "24:00"]] }).success).toBe(false);
    expect(openingHoursSchema.safeParse({ "1": [["08:00", "24:30"]] }).success).toBe(false);
  });
});

describe("Zeitraster rund um die Uhr", () => {
  const base = { durationMinutes: 60, slotStepMinutes: 30, capacity: 1, minLeadMinutes: -1e7, maxAdvanceDays: 3650, bookings: [], blocks: [] };
  const times = (dateStr: string, openingHours: OpeningHours, extra = {}) => computeSlots({ ...base, dateStr, openingHours, ...extra }).map((s) => s.time);

  it("beginnt auf der vollen Stunde und geht über Mitternacht", () => {
    const t = times("2026-12-22", everyDay("00:00", "24:00"));
    expect(t).toHaveLength(48);
    expect(t.slice(0, 3)).toEqual(["00:00", "00:30", "01:00"]);
    expect(t.at(-1)).toBe("23:30");
    const last = computeSlots({ ...base, dateStr: "2026-12-22", openingHours: everyDay("00:00", "24:00") }).at(-1)!;
    expect(last.endsAt.toISOString()).toBe("2026-12-22T23:30:00.000Z"); // 00:30 Schweizer Zeit am 23.12.
  });

  it("endet um Mitternacht, wenn der Folgetag nicht um 00:00 öffnet", () => {
    // Dienstag 24 h, Mittwoch geschlossen bzw. erst ab 08:00
    expect(times("2026-12-22", { "2": [["00:00", "24:00"]] }).at(-1)).toBe("23:00");
    expect(times("2026-12-22", { "2": [["00:00", "24:00"]], "3": [["08:00", "12:00"]] }).at(-1)).toBe("23:00");
  });

  it("nutzt am Folgetag nur die offene Zeit", () => {
    const oh: OpeningHours = { "2": [["18:00", "24:00"]], "3": [["00:00", "00:30"]] };
    expect(times("2026-12-22", oh).at(-1)).toBe("23:30");
    expect(times("2026-12-22", oh, { durationMinutes: 90 }).at(-1)).toBe("23:00");
  });

  it("Samstag auf Sonntag (Wochentag 6 → 0)", () => {
    expect(times("2026-12-26", { "6": [["00:00", "24:00"]], "0": [["00:00", "24:00"]] }).at(-1)).toBe("23:30");
  });

  it("eine Buchung über Mitternacht belegt auch den Folgetag", () => {
    const night = { startsAt: new Date("2026-12-22T22:30:00Z"), endsAt: new Date("2026-12-23T00:00:00Z") }; // 23:30–01:00
    const slots = computeSlots({ ...base, dateStr: "2026-12-23", openingHours: everyDay("00:00", "24:00"), bookings: [night] });
    expect(slots.filter((s) => !s.available).map((s) => s.time)).toEqual(["00:00", "00:30"]);
  });

  it("lässt die fehlende Stunde bei der Umstellung auf Sommerzeit aus", () => {
    const t = times("2027-03-28", everyDay("00:00", "24:00"));
    expect(t).not.toContain("02:00");
    expect(t).not.toContain("02:30");
    expect(new Set(t).size).toBe(46);
  });
});

describe("Serie bis Mitternacht", () => {
  it("Ende 24:00 ist gültig und liegt innerhalb der Öffnungszeit", () => {
    const p = { fromDate: "2026-12-22", untilDate: "2026-12-22", weekdays: [2], startTime: "22:00", endTime: "24:00" };
    expect(validatePattern(p)).toBeNull();
    const o = seriesOccurrences(p)[0]!;
    expect(o.endsAt.toISOString()).toBe("2026-12-22T23:00:00.000Z");
    expect(checkOccurrence({ occurrence: { ...o, startTime: p.startTime, endTime: p.endTime }, openingHours: everyDay("00:00", "24:00"), capacity: 1, requestedUnits: 1, bookings: [], blocks: [], now: new Date("2026-12-01T00:00:00Z") })).toBeNull();
  });
});
