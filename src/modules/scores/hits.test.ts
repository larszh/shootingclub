import { describe, expect, it } from "vitest";
import { appendShot, carryHits, clockDirection, fitHits, groupStats, hitsToJson, isHit, normalizeHit, parseHits, removeLastShot, replaceShotValue, ringValue, type Hit, type StageEntry } from "./hits";

const at = (r: number): Hit => [r, 0];

describe("ringValue", () => {
  it("ganze Ringe: Linie zählt zum höheren Ring, ausserhalb 0", () => {
    expect(ringValue([0, 0], 10, false)).toBe(10);
    expect(ringValue(at(0.1), 10, false)).toBe(10);
    expect(ringValue(at(0.101), 10, false)).toBe(9);
    expect(ringValue(at(0.9), 10, false)).toBe(2);
    expect(ringValue(at(1), 10, false)).toBe(1);
    expect(ringValue(at(1.001), 10, false)).toBe(0);
    for (let k = 1; k <= 10; k++) expect(ringValue(at((10 - k + 1) / 10), 10, false)).toBe(k);
  });

  it("Zehntel: 10.9 im Zentrum, 10.0 am Rand der Zehn, 1.0 am äusseren Rand", () => {
    expect(ringValue([0, 0], 10, true)).toBe(10.9);
    expect(ringValue(at(0.05), 10, true)).toBe(10.5);
    expect(ringValue(at(0.1), 10, true)).toBe(10);
    expect(ringValue(at(0.11), 10, true)).toBe(9.9);
    expect(ringValue(at(1), 10, true)).toBe(1);
    expect(ringValue(at(1.2), 10, true)).toBe(0);
  });

  it("Zehntel und ganze Ringe passen überall zusammen, auch bei anderen Maximalringen", () => {
    for (const max of [1, 4, 5, 10, 20, 100]) {
      for (let r = 0; r <= 1.2; r += 0.0137) {
        const h = normalizeHit(r * 0.6, r * 0.8);
        expect(Math.min(max, Math.floor(ringValue(h, max, true)))).toBe(ringValue(h, max, false));
        expect(ringValue(h, max, true)).toBeLessThanOrEqual(max + 0.9);
      }
    }
  });
});

describe("Speicherformat", () => {
  it("prüft Form und Bereich", () => {
    expect(isHit([1.5, -1.5])).toBe(true);
    expect(isHit([1.51, 0])).toBe(false);
    expect(isHit([Number.NaN, 0])).toBe(false);
    expect(isHit([0])).toBe(false);
    expect(isHit(null)).toBe(false);
    expect(normalizeHit(2, -0.123456)).toEqual([1.5, -0.1235]);
  });

  it("liest tolerant und immer parallel zu den Schüssen", () => {
    expect(parseHits("[[0.1,0.2],null]", 3)).toEqual([[0.1, 0.2], null, null]);
    expect(parseHits("[[0.1,0.2],[9,9]]", 2)).toEqual([[0.1, 0.2], null]);
    expect(parseHits("[null,null]", 2)).toBeNull();
    expect(parseHits("kaputt", 2)).toBeNull();
    expect(parseHits(null, 2)).toBeNull();
    expect(fitHits([[0, 0], [0.1, 0]], 1)).toEqual([[0, 0]]);
    expect(hitsToJson([null, null])).toBeNull();
    expect(hitsToJson([null, [0, 0.5]])).toBe("[null,[0,0.5]]");
  });
});

describe("carryHits (Gerät ohne Trefferbild)", () => {
  const hits: Hit[] = [[0, 0], [0.1, 0], [0.2, 0]];
  it("unveränderte Schüsse behalten ihre Lage", () => {
    expect(carryHits([10, 9, 8], hits, [10, 9, 8])).toEqual(hits);
    expect(carryHits([10, 9, 8], hits, [10, 9, 8, 7])).toEqual([...hits, null]);
    expect(carryHits([10, 9, 8], hits, [10, 9])).toEqual(hits.slice(0, 2));
  });
  it("ab der ersten Abweichung keine Lage", () => {
    expect(carryHits([10, 9, 8], hits, [10, 7, 8])).toEqual([[0, 0], null, null]);
    expect(carryHits([10, 9, 8], hits, [])).toBeNull();
    expect(carryHits([10], null, [10])).toBeNull();
  });
});

describe("Eingabe", () => {
  const empty: StageEntry = { shots: [], hits: null };
  it("ohne Lage bleibt hits null, mit Lage parallel", () => {
    const a = appendShot(empty, 9, null);
    expect(a).toEqual({ shots: [9], hits: null });
    const b = appendShot(a, 10, [0, 0]);
    expect(b).toEqual({ shots: [9, 10], hits: [null, [0, 0]] });
    expect(appendShot(b, 7, null)).toEqual({ shots: [9, 10, 7], hits: [null, [0, 0], null] });
  });
  it("Rückgängig entfernt Schuss und Lage, Korrektur behält die Lage", () => {
    const e: StageEntry = { shots: [9, 10], hits: [null, [0, 0]] };
    expect(removeLastShot(e)).toEqual({ shots: [9], hits: [null] });
    expect(replaceShotValue(e, 1, 9)).toEqual({ shots: [9, 9], hits: [null, [0, 0]] });
    expect(replaceShotValue(e, 5, 9)).toBe(e);
    expect(removeLastShot(empty)).toEqual(empty);
  });
});

describe("groupStats", () => {
  it("Uhrzeit-Richtung", () => {
    expect(clockDirection([0, 1])).toBe(12);
    expect(clockDirection([1, 0])).toBe(3);
    expect(clockDirection([0, -1])).toBe(6);
    expect(clockDirection([-1, 0])).toBe(9);
    expect(clockDirection([0.5, Math.sqrt(3) / 2])).toBe(1);
    expect(clockDirection([-0.5, Math.sqrt(3) / 2])).toBe(11);
    expect(clockDirection([-0.01, 1])).toBe(12);
  });

  it("Treffpunktlage, Streukreis und mittlerer Radius in Ringen", () => {
    const g = groupStats([[0.1, 0], null, [0.3, 0]], 10)!;
    expect(g.count).toBe(2);
    expect(g.center[0]).toBeCloseTo(0.2);
    expect(g.offsetRings).toBeCloseTo(2);
    expect(g.clock).toBe(3);
    expect(g.spreadRings).toBeCloseTo(2);
    expect(g.meanRadiusRings).toBeCloseTo(1);
    // Ringbreite hängt vom Maximalring ab
    expect(groupStats([[0.1, 0], [0.3, 0]], 5)!.offsetRings).toBeCloseTo(1);
  });

  it("ein Schuss: keine Streuung; zentriert: keine Richtung; ohne Lage: null", () => {
    expect(groupStats([[0.2, 0]], 10)).toMatchObject({ count: 1, spreadRings: null, meanRadiusRings: null });
    expect(groupStats([[0.2, 0], [-0.2, 0]], 10)!.clock).toBeNull();
    expect(groupStats([null], 10)).toBeNull();
    expect(groupStats(null, 10)).toBeNull();
  });
});
