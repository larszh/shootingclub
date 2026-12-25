import { describe, expect, it } from "vitest";
import { bracketSize, champion, podium, firstRound, nextDuel, resolveBracket, roundCount, seedOrder, splitRounds, type StoredDuel } from "./bracket";
import { pickScore, type ContestScore } from "./scores";
import { rankTeams } from "./team-ranking";

const sc = (userId: string, day: string, score: number, at = Date.parse(day)): ContestScore => ({ userId, day, score, at, matchId: `${userId}${day}${score}` });

describe("zählendes Resultat", () => {
  const list = [sc("a", "2027-01-05", 80), sc("a", "2027-01-10", 90), sc("a", "2027-02-01", 99), sc("b", "2027-01-10", 70)];
  it("bestes oder erstes im Zeitraum, Randtage zählen", () => {
    expect(pickScore(list, "a", "2027-01-05", "2027-01-10", "BEST")?.score).toBe(90);
    expect(pickScore(list, "a", "2027-01-05", "2027-01-10", "FIRST")?.score).toBe(80);
    expect(pickScore(list, "a", "2027-01-11", "2027-01-31", "BEST")).toBeNull();
  });
});

describe("Gruppenrangliste", () => {
  const cfg = { from: "2027-01-01", to: "2027-01-31", pick: "BEST", countBest: 2 };
  const m = (...ids: string[]) => ids.map((userId) => ({ userId, name: userId }));
  const scores = [sc("a", "2027-01-02", 90), sc("b", "2027-01-02", 80), sc("c", "2027-01-02", 70), sc("d", "2027-01-02", 95), sc("e", "2027-01-02", 75)];
  it("zählt nur die besten N und entscheidet Gleichstand über das beste Einzelresultat", () => {
    const r = rankTeams([{ id: "1", name: "Eins", members: m("a", "b", "c") }, { id: "2", name: "Zwei", members: m("d", "e") }, { id: "3", name: "Leer", members: m("x") }], scores, cfg);
    expect(r.map((t) => [t.name, t.rank, t.total])).toEqual([["Zwei", 1, 170], ["Eins", 2, 170], ["Leer", null, 0]]);
    expect(r[1]!.members.map((x) => x.counted)).toEqual([true, true, false]);
  });
  it("echter Gleichstand gibt gleichen Rang, danach wird übersprungen", () => {
    const s = [sc("a", "2027-01-02", 90), sc("b", "2027-01-02", 90), sc("c", "2027-01-02", 50)];
    const r = rankTeams([{ id: "1", name: "A", members: m("a") }, { id: "2", name: "B", members: m("b") }, { id: "3", name: "C", members: m("c") }], s, { ...cfg, countBest: null });
    expect(r.map((t) => t.rank)).toEqual([1, 1, 3]);
  });
});

describe("Cup: Auslosung", () => {
  it("Setzplätze: Stärkste treffen sich erst im Final, jede Zahl einmal", () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect([...seedOrder(64)].sort((a, b) => a - b)).toEqual(Array.from({ length: 64 }, (_, i) => i + 1));
  });
  it("Freilose gehen an die Bestgesetzten, nie zwei im selben Duell, niemand fehlt", () => {
    for (let n = 2; n <= 64; n++) {
      const ids = Array.from({ length: n }, (_, i) => `e${i + 1}`);
      const r1 = firstRound(ids);
      expect(r1.length).toBe(bracketSize(n) / 2);
      expect(r1.flatMap((d) => [d.aEntryId, d.bEntryId]).filter(Boolean).sort()).toEqual([...ids].sort());
      const byes = r1.filter((d) => !d.bEntryId).map((d) => Number(d.aEntryId.slice(1)));
      expect([...byes].sort((a, b) => a - b)).toEqual(Array.from({ length: bracketSize(n) - n }, (_, i) => i + 1));
    }
  });
  it("Runden teilen den Zeitraum lückenlos auf", () => {
    const w = splitRounds("2027-01-01", "2027-01-31", 3);
    expect(w).toEqual([{ round: 1, from: "2027-01-01", to: "2027-01-10" }, { round: 2, from: "2027-01-11", to: "2027-01-20" }, { round: 3, from: "2027-01-21", to: "2027-01-31" }]);
    expect(splitRounds("2027-01-01", "2027-01-01", 3).every((x) => x.from === "2027-01-01" && x.to === "2027-01-01")).toBe(true);
  });
});

describe("Cup: Verlauf", () => {
  const stored = (ids: string[]): StoredDuel[] => firstRound(ids).map((d) => ({ ...d, round: 1, aScore: null, bScore: null, winner: null }));
  const windows = splitRounds("2027-01-01", "2027-01-20", 2);
  const run = (duels: StoredDuel[], scores: Record<string, number>, today: string, pick = "BEST", n = 4) =>
    resolveBracket({ entryCount: n, duels, windows, today, pick, score: (id, round) => scores[`${id}:${round}`] ?? null });
  const ids = ["w", "x", "y", "z"]; // Runde 1: w–z, x–y

  it("solange die Runde läuft, ist nichts entschieden (ausser beim ersten Resultat)", () => {
    const s = { "w:1": 90, "z:1": 80 };
    expect(run(stored(ids), s, "2027-01-10")[0]![0]!.state).toBe("open");
    expect(run(stored(ids), s, "2027-01-10", "FIRST")[0]![0]).toMatchObject({ state: "done", winner: "A" });
    expect(run(stored(ids), s, "2027-01-11")[0]![0]).toMatchObject({ state: "done", winner: "A" });
  });
  it("wer nicht schiesst, verliert; Gleichstand und zwei Fehlende bleiben offen", () => {
    const r = run(stored(ids), { "z:1": 10, "x:1": 50, "y:1": 50 }, "2027-01-11");
    expect(r[0]![0]).toMatchObject({ winner: "B", state: "done" });
    expect(r[0]![1]).toMatchObject({ winner: null, state: "tie" });
    expect(r[1]![0]!.state).toBe("waiting");
    expect(run(stored(ids), {}, "2027-01-11")[0]![0]!.state).toBe("missing");
  });
  it("führt bis zum Sieger", () => {
    const r = run(stored(ids), { "w:1": 90, "z:1": 80, "x:1": 85, "y:1": 70, "w:2": 88, "x:2": 91 }, "2027-01-21");
    expect(r[1]![0]!.a!.entryId).toBe("w");
    expect(champion(r)).toBe("x");
    expect(nextDuel(r, "x")).toBeNull();
  });
  it("Entscheid von Hand gilt nur für diese Paarung", () => {
    const base = stored(ids);
    base[0] = { ...base[0]!, winner: "B" };
    const final: StoredDuel = { round: 2, position: 0, aEntryId: "w", bEntryId: "x", aScore: null, bScore: null, winner: "A" };
    const r = run([...base, final], { "x:1": 9 }, "2027-01-11");
    expect(r[0]![0]).toMatchObject({ winner: "B", decidedByHand: true });
    // Im Final steht jetzt z statt w: der alte Entscheid zählt nicht
    expect(r[1]![0]).toMatchObject({ winner: null, state: "open" });
  });
  it("Freilos kommt weiter, nächstes Duell wird gefunden", () => {
    const r = run(stored(["w", "x", "y"]), {}, "2027-01-02", "BEST", 3);
    expect(r[0]![0]).toMatchObject({ state: "bye", winner: "A" });
    expect(nextDuel(r, "w")).toMatchObject({ round: 2, state: "waiting" });
    expect(roundCount(3)).toBe(2);
  });
  describe("Duell um Platz 3", () => {
    const third = (duels: StoredDuel[], scores: Record<string, number>, today: string, n = 4) =>
      resolveBracket({ entryCount: n, duels, windows, today, pick: "BEST", thirdPlace: true, score: (id, round) => scores[`${id}:${round}`] ?? null });
    const semis = { "w:1": 90, "z:1": 80, "x:1": 85, "y:1": 70 };
    it("die Verlierer der Halbfinals schiessen in der letzten Runde", () => {
      const r = third(stored(ids), { ...semis, "w:2": 88, "x:2": 91, "z:2": 60, "y:2": 75 }, "2027-01-21");
      expect(r[1]!.map((d) => [d.a?.entryId, d.b?.entryId])).toEqual([["w", "x"], ["z", "y"]]);
      expect(podium(r)).toEqual({ first: "x", second: "w", third: "y" });
    });
    it("ohne Einstellung bleibt es beim Final", () => {
      const r = run(stored(ids), semis, "2027-01-11");
      expect(r[1]).toHaveLength(1);
      expect(podium(r)).toEqual({ first: null, second: null, third: null });
    });
    it("nächstes Duell der Verlierer, auch wenn der Gegner noch fehlt", () => {
      expect(nextDuel(third(stored(ids), semis, "2027-01-11"), "z")).toMatchObject({ round: 2, position: 1, state: "open" });
      const d = stored(ids);
      d[0] = { ...d[0]!, winner: "A" };
      expect(nextDuel(third(d, {}, "2027-01-02"), "z")).toMatchObject({ position: 1, state: "waiting" });
    });
    it("Entscheid von Hand gilt, Gleichstand bleibt offen", () => {
      const hand: StoredDuel = { round: 2, position: 1, aEntryId: "z", bEntryId: "y", aScore: null, bScore: null, winner: "A" };
      expect(podium(third([...stored(ids), hand], semis, "2027-01-11")).third).toBe("z");
      expect(third(stored(ids), { ...semis, "z:2": 5, "y:2": 5 }, "2027-01-21")[1]![1]).toMatchObject({ state: "tie", winner: null });
    });
    it("zu dritt steht Platz 3 nach dem einzigen Halbfinal fest", () => {
      const s3 = stored(["w", "x", "y"]);
      expect(third(s3, {}, "2027-01-02", 3)[1]![1]).toMatchObject({ state: "waiting", a: null });
      const r = third(s3, { "x:1": 5, "y:1": 9 }, "2027-01-11", 3);
      expect(podium(r)).toEqual({ first: null, second: null, third: "x" });
      expect(nextDuel(r, "x")).toBeNull();
    });
    it("zu zweit gibt es keinen dritten Platz", () => {
      expect(resolveBracket({ entryCount: 2, duels: stored(["w", "x"]), windows, today: "2027-01-02", pick: "BEST", thirdPlace: true, score: () => null })).toHaveLength(1);
      expect(resolveBracket({ entryCount: 2, duels: stored(["w", "x"]), windows, today: "2027-01-02", pick: "BEST", thirdPlace: true, score: () => null })[0]).toHaveLength(1);
    });
  });
  it("von Hand eingetragene Resultate entscheiden sofort, wenn beide da sind", () => {
    const d = stored(ids);
    d[0] = { ...d[0]!, aScore: 70, bScore: 71 };
    expect(run(d, { "w:1": 99 }, "2027-01-02")[0]![0]).toMatchObject({ winner: "B", state: "done", decidedByHand: false });
  });
});
