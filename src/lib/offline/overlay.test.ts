import { describe, expect, it } from "vitest";
import type { Hits } from "@/modules/scores/hits";
import { hitsFromView, overlayDirty, overlayHits, shotsFromView } from "./store";
import type { ScoreMatch } from "./types";

const view = {
  generatedAt: "2026-12-01T10:00:00.000Z",
  program: { stages: [{}, {}] },
  participants: [{ id: "a", results: [{ stageIndex: 0, shots: [10, 9], hits: [[0, 0], [0.1, 0]], total: 19 }] }, { id: "b", results: [] }],
} as unknown as ScoreMatch;
const at = Date.parse(view.generatedAt);

describe("Lokale Trefferlagen über der Serveransicht", () => {
  const base = shotsFromView(view);
  const baseHits = hitsFromView(view);
  const run = (entry: { shots: Record<string, number[][]>; hits?: Record<string, Array<Hits | null>>; dirty: Record<string, number>; synced?: Record<string, number> }) => ({
    shots: overlayDirty(base, entry, view.generatedAt),
    hits: overlayHits(baseHits, base, entry, view.generatedAt),
  });

  it("ohne lokale Änderung gilt der Server", () => {
    expect(run({ shots: { a: [[1], []] }, hits: { a: [null, null] }, dirty: {} })).toEqual({ shots: { a: [[10, 9], []], b: [[], []] }, hits: { a: [[[0, 0], [0.1, 0]], null], b: [null, null] } });
  });

  it("nicht übertragene Eingabe behält Schüsse und Lagen gemeinsam", () => {
    const r = run({ shots: { a: [[10], []] }, hits: { a: [[[0.05, 0]], null] }, dirty: { "a|0": 1 } });
    expect(r.shots.a![0]).toEqual([10]);
    expect(r.hits.a![0]).toEqual([[0.05, 0]]);
  });

  it("Eintrag einer älteren Version ohne Lagen: unveränderte Schüsse behalten die Lage des Servers", () => {
    expect(run({ shots: { a: [[10, 9, 8], []] }, dirty: { "a|0": 1 } }).hits.a![0]).toEqual([[0, 0], [0.1, 0], null]);
    expect(run({ shots: { a: [[7], []] }, dirty: { "a|0": 1 } }).hits.a![0]).toBeNull();
  });

  it("bestätigter Stand zählt nur, wenn er neuer ist als die Ansicht", () => {
    const local = { shots: { a: [[8], []] }, hits: { a: [[[0.2, 0]] as Hits, null] }, dirty: {} };
    expect(run({ ...local, synced: { "a|0": at + 1 } }).hits.a![0]).toEqual([[0.2, 0]]);
    expect(run({ ...local, synced: { "a|0": at - 1 } }).hits.a![0]).toEqual([[0, 0], [0.1, 0]]);
  });
});
