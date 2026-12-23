import { beforeEach, describe, expect, it } from "vitest";
import { ignoredConflict, nextPending, rebasePending } from "./series-op";
import type { OutboxOp, ScoreMatch, SyncEvent } from "./types";

/** Kleinster IndexedDB-Ersatz: genau das, was idb.ts braucht. */
const data: Record<string, Map<string, unknown>> = { outbox: new Map(), snapshot: new Map(), matches: new Map(), meta: new Map() };
const keyOf: Record<string, string> = { outbox: "key", snapshot: "tenantId", matches: "key", meta: "key" };
function request<T>(value: T) {
  const r = { result: value, onsuccess: null as null | (() => void) };
  queueMicrotask(() => r.onsuccess?.());
  return r;
}
const store = (name: string) => ({
  get: (k: string) => request(structuredClone(data[name]!.get(k))),
  getAll: () => request(structuredClone([...data[name]!.values()])),
  put: (v: Record<string, unknown>) => {
    data[name]!.set(String(v[keyOf[name]!]), structuredClone(v));
    return request(undefined);
  },
  delete: (k: string) => {
    data[name]!.delete(k);
    return request(undefined);
  },
});
(globalThis as Record<string, unknown>).indexedDB = {
  open: () =>
    request({
      transaction: () => {
        const tx = { objectStore: store, oncomplete: null as null | (() => void) };
        setTimeout(() => tx.oncomplete?.(), 0);
        return tx;
      },
    }),
};
(globalThis as Record<string, unknown>).BroadcastChannel = undefined;

import { onSyncEvent } from "./events";
import { applyAck, discardFailed, getMatchEntry, listCellOps, listConflicts, listOutbox, markOpError, markSent, recordShots, resolveConflict, retryFailed, upsertServerView } from "./store";
import { sendable } from "./outbox";

const view = (shots: number[], at = 1_000): ScoreMatch =>
  ({
    id: "m1", title: "T", status: "OPEN", generatedAt: new Date(at).toISOString(),
    program: { name: "P", scoringMode: "RINGS_INT", stages: [{ name: "S1", shots: 5, maxPerShot: 10, distanceM: 10 }] },
    participants: [{ id: "p1", name: "Beat", results: [{ stageIndex: 0, shots, hits: null, total: 0 }] }],
  }) as unknown as ScoreMatch;
const ctx = (shots: number[]) => ({ storageKey: "s:m1", view: view(shots), tenantId: "t1", userId: "u1" });
const tap = (seen: number[], next: number[], ts: number) => recordShots(ctx(seen), "p1", 0, next, ts, null, { shots: seen, hits: null });
const save = async () => (await listOutbox("u1")).find((o) => o.type === "saveStageResult") as Extract<OutboxOp, { type: "saveStageResult" }>;
const local = async () => (await getMatchEntry("s:m1"))!;
const events: SyncEvent[] = [];
onSyncEvent((e) => void events.push(e));
const conflictResult = (op: OutboxOp, shots: number[]) => ({ id: op.id, ok: false, code: "conflict", retry: false, error: "x", current: { shots, hits: null } });

describe("series-op", () => {
  it("Ausgangsstand der ersten unbestätigten Änderung bleibt, nur abgeschickte Zwischenstände werden gemerkt", () => {
    const seen = { shots: [9], hits: null };
    const a = nextPending(null, seen);
    expect(a).toEqual({ origin: seen });
    expect(nextPending({ shots: [9, 8], ...a }, { shots: [9, 8], hits: null })).toEqual({ origin: seen });
    expect(nextPending({ shots: [9, 8], ...a, sentOnce: true }, { shots: [9, 8], hits: null })).toEqual({ origin: seen, sent: [[9, 8]] });
    // Eintrag einer älteren Version: weiterhin ohne Ausgangsstand
    expect(nextPending({ shots: [9] }, seen)).toEqual({});
    expect(rebasePending({ shots: [1], origin: seen, sent: [[2]] }, { shots: [3], hits: null })).toEqual({ shots: [1], origin: { shots: [3], hits: null }, sent: undefined });
  });
  it("Übergangenes ist nur dann kein Konflikt, wenn dasselbe gespeichert ist", () => {
    expect(ignoredConflict({ ignored: true, current: { shots: [9], hits: null } }, { shots: [5], hits: null })).toEqual({ shots: [9], hits: null });
    expect(ignoredConflict({ ignored: true, current: { shots: [5], hits: [[0, 0]] } }, { shots: [5], hits: null })).toBeNull();
    expect(ignoredConflict({ ignored: false, current: { shots: [9], hits: null } }, { shots: [5], hits: null })).toBeNull();
  });
});

describe("Outbox: Konflikte und abgelehnte Eingaben", () => {
  beforeEach(async () => {
    for (const m of Object.values(data)) m.clear();
    await upsertServerView(view([9]), "t1", "u1");
    events.length = 0;
  });

  it("base über mehrere Eingaben, nach Bestätigung unterwegs neu gesetzt", async () => {
    await tap([9], [9, 8], 2_000);
    const [sent] = await markSent([await save()]);
    await tap([9, 8], [9, 8, 7], 2_001);
    expect((await save()).payload).toMatchObject({ shots: [9, 8, 7], base: [9], sent: [[9, 8]] });
    expect(await applyAck(sent!, { id: sent!.id, ok: true, current: { shots: [9, 8], hits: null } })).toBe("acked");
    const op = await save();
    expect(op.payload.base).toEqual([9, 8]);
    expect(op.payload.sent).toBeUndefined();
    // Eine inzwischen ersetzte Operation wird nicht mehr gesendet
    expect(await markSent([sent!])).toEqual([]);
  });

  it("Konflikt: Eingabe bleibt, blindes Wiederholen und Verwerfen lassen sie stehen", async () => {
    await tap([9], [9, 10], 2_000);
    const op = await save();
    await markOpError(op, conflictResult(op, [9, 8, 7]), 0);
    await retryFailed("u1");
    await discardFailed("u1");
    expect(await listCellOps("s:m1")).toEqual([expect.objectContaining({ participantKey: "p1", stageIndex: 0, shots: [9, 10], conflict: { shots: [9, 8, 7], hits: null } })]);
    expect(await listConflicts("u1")).toEqual([expect.objectContaining({ matchTitle: "T", participantName: "Beat", mode: "RINGS_INT" })]);
    expect(sendable(await listOutbox("u1"), Date.now(), true)).toEqual([]);
    // Neue Serveransicht (Live) überschreibt die Eingabe nicht
    await upsertServerView(view([9, 8, 7], 9_000), "t1", "u1");
    expect((await local()).shots.p1![0]).toEqual([9, 10]);
  });

  it("«Meine Eingabe»: nochmals senden mit dem gezeigten Stand als Ausgangsstand", async () => {
    await tap([9], [9, 10], 2_000);
    const op = await save();
    await markOpError(op, conflictResult(op, [9, 8, 7]), 0);
    expect(await resolveConflict(op.key, "mine")).toBe(true);
    const again = await save();
    expect(again).toMatchObject({ failed: false, payload: { shots: [9, 10], base: [9, 8, 7] } });
    expect(again.id).not.toBe(op.id);
    expect(again.conflict).toBeUndefined();
    expect(await resolveConflict(op.key, "mine")).toBe(false);
  });

  it("«Gespeicherten Stand»: Eintrag weg, Serie zeigt den Serverstand", async () => {
    await tap([9], [9, 10], 2_000);
    const op = await save();
    await markOpError(op, conflictResult(op, [9, 8, 7]), 0);
    await resolveConflict(op.key, "server");
    expect(await listOutbox("u1")).toEqual([]);
    expect(await local()).toMatchObject({ shots: { p1: [[9, 8, 7]] }, dirty: {} });
    expect(events).toContainEqual({ type: "cell", key: "s:m1", participantKey: "p1", stageIndex: 0, shots: [9, 8, 7], hits: null, dirtyAt: null });
  });

  it("«Verwerfen» einer abgelehnten Eingabe: sofort zurück auf den Ausgangsstand", async () => {
    await tap([9], [9, 6], 2_000);
    const op = await save();
    await markOpError(op, { id: op.id, ok: false, retry: false, code: "finished", error: "Durchgang ist abgeschlossen." }, 0);
    expect(await listCellOps("s:m1")).toEqual([expect.objectContaining({ error: "Durchgang ist abgeschlossen.", conflict: null })]);
    await discardFailed("u1");
    expect(await local()).toMatchObject({ shots: { p1: [[9]] }, dirty: {} });
    expect(events).toContainEqual(expect.objectContaining({ type: "cell", shots: [9], dirtyAt: null }));
    // Der nächste Schuss baut nicht auf dem verworfenen auf
    await tap([9], [9, 5], 3_000);
    expect((await save()).payload).toMatchObject({ shots: [9, 5], base: [9] });
    expect((await save()).payload.sent).toBeUndefined();
  });

  it("vom Server übergangen (alter Eintrag ohne Ausgangsstand): Konflikt statt «gespeichert», auch aus dem Service Worker", async () => {
    await tap([9], [5], 2_000);
    const op = { ...(await save()), origin: undefined };
    data.outbox!.clear();
    expect(await applyAck(op, { id: op.id, ok: true, ignored: true, current: { shots: [9, 8, 7], hits: null } })).toBe("conflict");
    expect(await save()).toMatchObject({ failed: true, conflict: { shots: [9, 8, 7] } });
    expect((await local()).dirty).toEqual({ "p1|0": 2_000 });
  });

  it("Abschluss wartet, solange ein Konflikt offen ist", async () => {
    await tap([9], [9, 10], 2_000);
    const op = await save();
    const status = { ...op, key: "st|s:m1", id: "x", type: "setMatchStatus", payload: { matchId: "m1", status: "FINISHED", clientUpdatedAt: 1 } } as OutboxOp;
    expect(sendable([op, status], 0, true)).toHaveLength(2);
    expect(sendable([{ ...op, failed: true, conflict: { shots: [], hits: null } }, status], 0, true)).toEqual([]);
  });
});
