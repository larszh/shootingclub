import { beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ perms: [] as string[], userId: "u1", updated: null as unknown, p: { isOfficial: false, tenantId: "t1", kind: "FS" } }));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/audit", () => ({ audit: async () => undefined }));
vi.mock("@/lib/i18n", async () => ({ getRequestLocale: async () => "de", getT: (await import("@/lib/i18n/core")).getT }));
vi.mock("@/lib/tenant", () => ({ requireModule: async () => ({ user: { id: s.userId, name: "X" }, tenant: { id: "t1" }, can: (p: string) => s.perms.includes(p) }) }));
vi.mock("./awards-queries", () => ({ clubWeaponCategories: async () => ["A", "D"] }));
vi.mock("./queries", () => ({ currentSwissYear: () => 2026, canEditYear: (c: { can: (p: string) => boolean }) => c.can("results.verify") || c.can("tenant.manage") }));
vi.mock("@/lib/db", () => ({
  db: {
    matchParticipant: {
      findUnique: async () => ({ id: "p1", userId: "u1", isOfficial: s.p.isOfficial, weaponCategory: null, guestName: null, user: { name: "X" }, match: { id: "m1", tenantId: s.p.tenantId, date: new Date(), programId: "pr", program: { name: "FS", officialKind: s.p.kind } } }),
      update: async ({ data }: { data: unknown }) => void (s.updated = data),
    },
  },
}));

import { setWeaponCategoryAction } from "./awards-actions";

describe("setWeaponCategoryAction", () => {
  beforeEach(() => {
    s.perms = [];
    s.userId = "u1";
    s.updated = null;
    s.p = { isOfficial: false, tenantId: "t1", kind: "FS" };
  });

  it("Schütze setzt die eigene Kategorie, nur aus den Limiten des Vereins", async () => {
    expect((await setWeaponCategoryAction("p1", "d")).ok).toBe(true);
    expect(s.updated).toEqual({ weaponCategory: "D" });
    expect((await setWeaponCategoryAction("p1", "X")).ok).toBe(false);
  });

  it("andere Mitglieder dürfen nicht, der Schützenmeister schon", async () => {
    s.userId = "u2";
    expect((await setWeaponCategoryAction("p1", "D")).ok).toBe(false);
    s.perms = ["results.verify"];
    expect((await setWeaponCategoryAction("p1", "D")).ok).toBe(true);
  });

  it("amtlich bestätigt: nur noch mit results.verify", async () => {
    s.p.isOfficial = true;
    expect((await setWeaponCategoryAction("p1", "D")).ok).toBe(false);
    s.perms = ["tenant.manage"];
    expect((await setWeaponCategoryAction("p1", "D")).ok).toBe(false);
    expect(s.updated).toBeNull();
    s.perms = ["results.verify"];
    expect((await setWeaponCategoryAction("p1", "D")).ok).toBe(true);
  });

  it("nicht in einem anderen Verein oder Programm", async () => {
    s.perms = ["results.verify"];
    s.p.tenantId = "t2";
    expect((await setWeaponCategoryAction("p1", "D")).ok).toBe(false);
    s.p = { isOfficial: false, tenantId: "t1", kind: "OP" };
    expect((await setWeaponCategoryAction("p1", "D")).ok).toBe(false);
  });
});
