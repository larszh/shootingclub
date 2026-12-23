import { describe, expect, it } from "vitest";
import { livePageKey, mergeLive, type LiveCells, type LiveParticipant } from "./live-merge";

const local: LiveCells = { shots: { a: [[10, 9], []], b: [[8], []] }, hits: { a: [null, null], b: [[[0.1, 0]], null] } };
const none = () => false;

describe("mergeLive", () => {
  it("gleicher Stand: dieselben Objekte, keine Änderung", () => {
    const incoming: LiveParticipant[] = [
      { id: "a", results: [{ stageIndex: 0, shots: [10, 9], hits: null, total: 19 }] },
      { id: "b", results: [{ stageIndex: 0, shots: [8], hits: [[0.1, 0]], total: 8 }] },
    ];
    const r = mergeLive(local, incoming, 2, none);
    expect(r).toMatchObject({ changed: false, skipped: false });
    expect(r.shots).toBe(local.shots);
    expect(r.hits).toBe(local.hits);
  });

  it("übernimmt Schüsse und Lagen anderer, ohne den Ausgangsstand zu verändern", () => {
    const before = JSON.stringify(local);
    const r = mergeLive(local, [{ id: "b", results: [{ stageIndex: 0, shots: [8, 7], hits: [[0.1, 0], null], total: 15 }, { stageIndex: 1, shots: [10], hits: null, total: 10 }] }], 2, none);
    expect(r.changed).toBe(true);
    expect(r.shots.b).toEqual([[8, 7], [10]]);
    expect(r.hits.b).toEqual([[[0.1, 0], null], null]);
    expect(r.shots.a).toBe(local.shots.a);
    expect(JSON.stringify(local)).toBe(before);
  });

  it("eigene, nicht bestätigte Eingabe bleibt und wird als ausgelassen gemeldet", () => {
    const incoming: LiveParticipant[] = [{ id: "a", results: [{ stageIndex: 0, shots: [10], total: 10 }] }, { id: "b", results: [{ stageIndex: 0, shots: [], total: 0 }] }];
    const r = mergeLive(local, incoming, 2, (ck) => ck === "a|0");
    expect(r.shots.a).toBe(local.shots.a);
    expect(r.shots.b).toEqual([[], []]);
    expect(r).toMatchObject({ changed: true, skipped: true });
  });

  it("unbekannte Teilnehmer werden ignoriert; lokale Liste ohne eine Lage gilt als «keine Lage»", () => {
    expect(mergeLive(local, [{ id: "x", results: [{ stageIndex: 0, shots: [1], total: 1 }] }], 2, none).changed).toBe(false);
    const nulls: LiveCells = { shots: { a: [[5]] }, hits: { a: [[null]] } };
    expect(mergeLive(nulls, [{ id: "a", results: [{ stageIndex: 0, shots: [5], hits: null, total: 5 }] }], 1, none).changed).toBe(false);
  });
});

describe("livePageKey", () => {
  const p = { id: "a", userId: "u", isOfficial: false, attempt: null, passed: null, weaponCategory: null };
  it("ändert sich bei Status, Bestätigung, Zuordnung und Waffenkategorie", () => {
    const base = livePageKey({ status: "OPEN", participants: [p] });
    expect(livePageKey({ status: "OPEN", participants: [{ ...p }] })).toBe(base);
    for (const m of [
      { status: "FINISHED", participants: [p] },
      { status: "OPEN", participants: [{ ...p, isOfficial: true }] },
      { status: "OPEN", participants: [{ ...p, userId: null }] },
      { status: "OPEN", participants: [{ ...p, weaponCategory: "D" }] },
    ]) expect(livePageKey(m)).not.toBe(base);
  });
});
