import { describe, expect, it } from "vitest";
import { isNoise, maskText, safeError, safeRoute } from "./sanitize";

describe("Fehlerprotokoll: säubern", () => {
  it("Pfade ohne IDs, Parameter und geheime Links", () => {
    expect(safeRoute("/events/cmy2vax6a00039l7di9dyq2kk?original=1")).toBe("/events/[id]");
    expect(safeRoute("/r/g/AbCdEfGhIjKl9")).toBe("/r/g/[id]");
    expect(safeRoute("/invite/abcdefghijklmnopqrstuvwxyzabcdef")).toBe("/invite/[id]");
    expect(safeRoute("/(app)/events/[id]")).toBe("/(app)/events/[id]");
    expect(safeRoute("/admin/bookings/resources")).toBe("/admin/bookings/resources");
    expect(safeRoute("/invoices/2026")).toBe("/invoices/[id]");
    expect(safeRoute("https://x.ch/a")).toBeNull();
    expect(safeRoute(null)).toBeNull();
  });

  it("maskiert Mailadressen, Links, Schlüssel und Telefonnummern", () => {
    const s = maskText("Mail an hans.muster@example.ch, Tel. +41 79 123 45 67, https://x.ch/r/abc, Token abcdef1234567890xyz");
    expect(s).not.toMatch(/muster|79 123|x\.ch|1234567890/);
    expect(s).toContain("[mail]");
    expect(s).toContain("[id]");
    expect(maskText("Cannot read properties of undefined (reading 'name')")).toBe("Cannot read properties of undefined (reading 'name')");
  });

  it("Prisma: nur die letzte Zeile, ohne Werte der Abfrage", () => {
    const e = safeError({ name: "PrismaClientKnownRequestError", message: "\nInvalid `db.user.create()` invocation:\n{ data: { name: \"Hans Muster\" } }\nUnique constraint failed on the constraint: `User_email_key`" });
    expect(e.message).toBe("Unique constraint failed on the constraint: `User_email_key`");
  });

  it("Stack ohne Serverpfade und Adressen", () => {
    const e = safeError({ name: "TypeError", message: "x", stack: "TypeError: Hans\n    at foo (/home/standchef/htdocs/app/.next/server/chunks/12.js:1:200)\n    at https://standchef.ch/r/geheim123/_next/a.js:3:4" });
    expect(e.stack).toContain("12.js:1:200");
    expect(e.stack).not.toMatch(/home|geheim|Hans/);
  });

  it("überspringt Funkloch, Abbruch und alte Seiten nach einem Update", () => {
    for (const m of ["Failed to fetch", "The operation was aborted", "Loading chunk 12 failed", "Failed to find Server Action \"x\""]) expect(isNoise({ name: "Error", message: m })).toBe(true);
    expect(isNoise({ name: "TypeError", message: "x is not a function" })).toBe(false);
  });
});
