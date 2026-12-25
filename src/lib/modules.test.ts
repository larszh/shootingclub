import { describe, expect, it } from "vitest";
import { MODULE_GROUPS, MODULES } from "./modules";

describe("Module", () => {
  it("jedes Modul steht auf der Modulseite in genau einer Gruppe", () => {
    expect(MODULE_GROUPS.flatMap((g) => g.modules).sort()).toEqual(MODULES.map((m) => m.key).sort());
  });
});
