import { describe, expect, it } from "vitest";
import type { Hits } from "./hits";
import { decideSave, sameStage, type StoredStage } from "./save-decision";

const st = (shots: number[], hits: Hits | null = null): StoredStage => ({ shots, hits });

describe("decideSave", () => {
  it("ohne Ausgangsstand: bisheriges Verhalten", () => {
    expect(decideSave(st([9]), { shots: [10], hits: undefined }, undefined)).toBe("legacy");
  });
  it("Ausgangsstand stimmt", () => {
    expect(decideSave(st([]), { shots: [10], hits: undefined }, [])).toBe("apply");
    expect(decideSave(st([10.4]), { shots: [10.4, 9.1], hits: undefined }, [10.4])).toBe("apply");
    // Rückgängig und gleicher Wert an anderer Lage
    expect(decideSave(st([10], [[0, 0]]), { shots: [10], hits: [[0.1, 0]] }, [10])).toBe("apply");
  });
  it("gleiche Liste schon gespeichert", () => {
    expect(decideSave(st([10, 9]), { shots: [10, 9], hits: undefined }, [])).toBe("same");
    expect(decideSave(st([10], [[0, 0]]), { shots: [10], hits: [[0, 0]] }, [])).toBe("same");
  });
  it("gleiche Werte, aber andere Lagen: nicht still verlieren", () => {
    expect(decideSave(st([10]), { shots: [10], hits: [[0, 0]] }, [])).toBe("conflict");
  });
  it("Konflikt, auch wenn die eigene Liste die gespeicherte verlängert", () => {
    expect(decideSave(st([9, 8, 7]), { shots: [10], hits: undefined }, [])).toBe("conflict");
    expect(decideSave(st([9]), { shots: [9, 8], hits: undefined }, [])).toBe("conflict");
  });
  it("eigener unbestätigter Zwischenstand", () => {
    expect(decideSave(st([9]), { shots: [9, 8], hits: undefined }, [], [[9]])).toBe("apply");
    expect(decideSave(st([7]), { shots: [9, 8], hits: undefined }, [], [[9]])).toBe("conflict");
  });
  it("sameStage: Liste nur mit null zählt als ohne Lage", () => {
    expect(sameStage(st([5], [null]), st([5]))).toBe(true);
  });
});
