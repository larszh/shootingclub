import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: string; shotsJson: string; hitsJson: string | null; total: number; clientUpdatedAt: Date | null };
const state = vi.hoisted(() => ({ row: null as unknown, mode: "RINGS_INT", raceRow: null as unknown }));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/audit", () => ({ audit: async () => undefined }));
vi.mock("@/lib/db", () => {
  const row = () => state.row as Row | null;
  return {
    db: {
      match: {
        findUnique: async () => ({
          id: "m1", tenantId: "t1", status: "OPEN", createdById: "u1",
          participants: [{ id: "p1", userId: "u1", sortOrder: 0, isOfficial: false }, { id: "p2", userId: "u2", sortOrder: 1, isOfficial: true }],
          program: { scoringMode: state.mode, officialKind: null, stagesJson: JSON.stringify([{ name: "S", distanceM: 10, shots: 5, maxPerShot: 10 }]) },
        }),
      },
      matchParticipant: { findMany: async () => [] },
      matchResult: {
        findUnique: async () => row(),
        create: async ({ data }: { data: Row }) => {
          if (state.raceRow) {
            state.row = state.raceRow;
            state.raceRow = null;
            throw Object.assign(new Error("unique"), { code: "P2002" });
          }
          state.row = { ...data, id: "r1" };
        },
        updateMany: async ({ where, data }: { where: { OR: [unknown, { clientUpdatedAt: { lte: Date } }] }; data: Partial<Row> }) => {
          const cur = row()!;
          if (cur.clientUpdatedAt && cur.clientUpdatedAt > where.OR[1].clientUpdatedAt.lte) return { count: 0 };
          state.row = { ...cur, ...data };
          return { count: 1 };
        },
      },
    },
  };
});

import { saveStageResultCore, type SaveStageResultInput } from "./sync";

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
    state.raceRow = null;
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

  it("gleichzeitig angelegt: der gespeicherte Stand zählt mit", async () => {
    state.raceRow = { id: "r9", shotsJson: "[10]", hitsJson: "[[0,0]]", total: 10, clientUpdatedAt: new Date(T - 5) };
    expect((await save({ shots: [10, 9] })).ok).toBe(true);
    expect(stored()).toEqual({ shots: [10, 9], hits: [[0, 0], null] });
  });

  it("keine Lage bei Treffer/Fehler; amtlich bestätigte Resultate bleiben gesperrt", async () => {
    state.mode = "HITS";
    await save({ shots: [1], hits: [[0, 0]] });
    expect(stored().hits).toBeNull();
    expect(await save({ participantKey: "p2", shots: [1], hits: [[0, 0]] })).toMatchObject({ ok: false, code: "official_locked" });
  });
});
