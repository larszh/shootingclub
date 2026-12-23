import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: string; shotsJson: string; hitsJson: string | null; total: number; clientUpdatedAt: Date | null };
const state = vi.hoisted(() => ({ row: null as unknown, mode: "RINGS_INT", locked: false }));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/audit", () => ({ audit: async () => undefined }));
vi.mock("@/lib/db", () => {
  const row = () => state.row as Row | null;
  const db = {
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
        state.locked = true;
        try {
          return await fn(db);
        } finally {
          state.locked = false;
        }
      },
      $queryRaw: async (_: unknown, id: string) => [{ isOfficial: id === "p2" ? 1 : 0 }],
      match: {
        findUnique: async () => ({
          id: "m1", tenantId: "t1", status: "OPEN", createdById: "u1",
          participants: [{ id: "p1", userId: "u1", sortOrder: 0, isOfficial: false }, { id: "p2", userId: "u2", sortOrder: 1, isOfficial: true }],
          program: { scoringMode: state.mode, officialKind: null, stagesJson: JSON.stringify([{ name: "S", distanceM: 10, shots: 5, maxPerShot: 10 }]) },
        }),
      },
      tenantModule: { findFirst: async () => null },
      matchParticipant: { findMany: async () => [] },
      matchResult: {
        // Lesen und Schreiben nur unter der Zeilensperre
        findUnique: async () => {
          expect(state.locked).toBe(true);
          return row();
        },
        create: async ({ data }: { data: Row }) => {
          expect(state.locked).toBe(true);
          state.row = { ...data, id: "r1" };
        },
        update: async ({ data }: { data: Partial<Row> }) => {
          expect(state.locked).toBe(true);
          state.row = { ...row()!, ...data };
        },
      },
  };
  return { db };
});

import { processSyncOps, saveStageResultCore, type SaveStageResultInput } from "./sync";

const actor = { userId: "u1", tenantId: "t1", can: () => false };
const T = Date.UTC(2026, 11, 1);
const save = (input: Partial<SaveStageResultInput> & { shots: number[] }, at = T) =>
  saveStageResultCore(actor, { matchId: "m1", participantKey: "p1", stageIndex: 0, clientUpdatedAt: at, ...input } as SaveStageResultInput);
const stored = () => {
  const r = state.row as Row;
  return { shots: JSON.parse(r.shotsJson) as number[], hits: r.hitsJson ? (JSON.parse(r.hitsJson) as unknown) : null };
};

describe("saveStageResultCore: Trefferlage", () => {
  beforeEach(() => {
    state.row = null;
    state.mode = "RINGS_INT";
  });

  it("speichert die Lagen parallel zu den Schüssen", async () => {
    expect((await save({ shots: [10, 9], hits: [[0, 0], null] })).ok).toBe(true);
    expect(stored()).toEqual({ shots: [10, 9], hits: [[0, 0], null] });
    await save({ shots: [10], hits: [[0, 0]] }, T + 1);
    expect(stored()).toEqual({ shots: [10], hits: [[0, 0]] });
  });

  it("ohne Angabe bleiben die Lagen unveränderter Schüsse erhalten", async () => {
    await save({ shots: [10, 9], hits: [[0, 0], [0.15, 0]] });
    await save({ shots: [10, 9] }, T + 1);
    expect(stored().hits).toEqual([[0, 0], [0.15, 0]]);
    await save({ shots: [10, 9, 8] }, T + 2);
    expect(stored().hits).toEqual([[0, 0], [0.15, 0], null]);
    await save({ shots: [10, 7, 8] }, T + 3);
    expect(stored().hits).toEqual([[0, 0], null, null]);
  });

  it("ausdrücklich ohne Lage: wird übernommen", async () => {
    await save({ shots: [10], hits: [[0, 0]] });
    await save({ shots: [10], hits: [null] }, T + 1);
    expect(stored().hits).toBeNull();
  });

  it("ungültige Länge oder Koordinaten werden abgelehnt", async () => {
    for (const hits of [[[0, 0]], [[0, 0], [1.6, 0]], [[0, 0], [0]], [[0, 0], ["a", 0]], [[0, 0], undefined]]) {
      expect(await save({ shots: [10, 9], hits: hits as never })).toMatchObject({ ok: false, code: "invalid" });
    }
    expect(state.row).toBeNull();
  });

  it("ältere Änderung wird ignoriert und lässt die Lagen stehen", async () => {
    await save({ shots: [10], hits: [[0, 0]] }, T + 10);
    expect(await save({ shots: [9], hits: [[0.15, 0]] }, T)).toMatchObject({ ok: true, ignored: true });
    expect(stored()).toEqual({ shots: [10], hits: [[0, 0]] });
  });

  it("keine Lage bei Treffer/Fehler; amtlich bestätigte Resultate bleiben gesperrt", async () => {
    state.mode = "HITS";
    await save({ shots: [1], hits: [[0, 0]] });
    expect(stored().hits).toBeNull();
    expect(await save({ participantKey: "p2", shots: [1], hits: [[0, 0]] })).toMatchObject({ ok: false, code: "official_locked" });
  });
});

describe("saveStageResultCore: gleiche Serie auf zwei Geräten", () => {
  beforeEach(() => {
    state.row = null;
    state.mode = "RINGS_INT";
  });

  it("veralteter Ausgangsstand: nichts überschrieben, gespeicherter Stand geht zurück", async () => {
    await save({ shots: [9, 8, 7], base: [] });
    const r = await save({ shots: [10], base: [], hits: [[0, 0]] }, T + 60_000);
    expect(r).toMatchObject({ ok: false, code: "conflict", retry: false, current: { shots: [9, 8, 7], hits: null } });
    expect(stored().shots).toEqual([9, 8, 7]);
  });

  it("passender Ausgangsstand: gespeichert, auch wenn die Uhr des Geräts nachgeht", async () => {
    await save({ shots: [9, 8, 7], base: [] }, T + 180_000);
    expect(await save({ shots: [9, 8, 7, 5], base: [9, 8, 7] }, T)).toMatchObject({ ok: true, ignored: false, total: 29 });
    expect(stored().shots).toEqual([9, 8, 7, 5]);
    // Zeitstempel geht nie zurück
    expect((state.row as Row).clientUpdatedAt).toEqual(new Date(T + 180_000));
  });

  it("Wiederholung nach verlorener Antwort ist in Ordnung, auch mit weiterem Schuss", async () => {
    await save({ shots: [9], base: [] });
    expect(await save({ shots: [9], base: [] })).toMatchObject({ ok: true, ignored: false });
    expect(await save({ shots: [9, 8], base: [], sent: [[9]] })).toMatchObject({ ok: true });
    expect(stored().shots).toEqual([9, 8]);
  });

  it("Entscheid «meine Eingabe» fängt eine dritte Änderung ab", async () => {
    await save({ shots: [9, 8, 7], base: [] });
    await save({ shots: [9, 8, 7, 6], base: [9, 8, 7] });
    expect(await save({ shots: [10], base: [9, 8, 7] })).toMatchObject({ ok: false, code: "conflict", current: { shots: [9, 8, 7, 6] } });
    expect(await save({ shots: [10], base: [9, 8, 7, 6] })).toMatchObject({ ok: true });
    expect(stored().shots).toEqual([10]);
  });

  it("ohne Ausgangsstand wie bisher; Übergangenes meldet den gespeicherten Stand", async () => {
    await save({ shots: [9, 8, 7] }, T + 10);
    expect(await save({ shots: [10] }, T + 20)).toMatchObject({ ok: true, ignored: false });
    expect(await save({ shots: [5] }, T)).toMatchObject({ ok: true, ignored: true, current: { shots: [10] } });
  });
});

describe("processSyncOps: Abschluss wartet auf den Entscheid", () => {
  it("Konflikt und Abschluss im selben Paket: Durchgang bleibt offen", async () => {
    state.row = { id: "r1", shotsJson: "[9]", hitsJson: null, total: 9, clientUpdatedAt: new Date(T) };
    const user = { id: "u1", isSuperAdmin: false, memberships: [{ tenantId: "t1", role: "MEMBER" }] } as never;
    const op = { tenantId: "t1", userId: "u1" };
    const res = await processSyncOps(user, [
      { ...op, id: "a", type: "saveStageResult", payload: { matchId: "m1", participantKey: "p1", stageIndex: 0, shots: [10], base: [], clientUpdatedAt: T } },
      { ...op, id: "b", type: "setMatchStatus", payload: { matchId: "m1", status: "FINISHED", clientUpdatedAt: T } },
    ]);
    expect(res[0]).toMatchObject({ ok: false, code: "conflict", retry: false, current: { shots: [9] } });
    expect(res[1]).toMatchObject({ ok: false, code: "pending_conflict", retry: true });
  });
});
