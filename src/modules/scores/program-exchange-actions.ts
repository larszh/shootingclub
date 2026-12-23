"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { throttle } from "@/lib/auth";
import { requirePermission } from "@/lib/tenant";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { getRequestLocale, getT } from "@/lib/i18n";
import { trMsg } from "@/lib/i18n/extra/admin1/msg";
import { parseProgramFile, PROGRAM_FILE_MAX_BYTES } from "./program-exchange";
import { PROGRAM_FILE_MAX_KB, programFileErrorText } from "./program-exchange-text";
import { localizedProgramName } from "./preset-i18n";
import type { ProgramInput } from "./types";

export type ProgramImportPreview = {
  program: ProgramInput;
  /** Namen der im Verein sichtbaren Programme (Hinweis auf gleichen Namen) */
  existingNames: string[];
};

/** Datei prüfen und Vorschau liefern. Schreibt nichts. */
export async function previewProgramImportAction(text: string): Promise<ActionResult<ProgramImportPreview>> {
  const ctx = await requirePermission("tenant.programs.manage");
  const locale = await getRequestLocale();
  const t = getT(locale);
  if (!ctx.hasModule("scores")) return fail(t("exchange.prog.err.moduleOff"));
  if (typeof text !== "string") return fail(t("exchange.prog.err.noFile"));
  const parsed = parseProgramFile(text);
  if (!parsed.ok) return fail(programFileErrorText(t, parsed.error));
  const existing = await db.program.findMany({
    where: { OR: [{ tenantId: null, isArchived: false }, { tenantId: ctx.tenant.id }] },
    select: { name: true, tenantId: true },
  });
  // Globale Programme erscheinen in der Sprache der Person: beide Schreibweisen vergleichen
  const existingNames = [...new Set(existing.flatMap((p) => (p.tenantId ? [p.name] : [p.name, localizedProgramName(p.name, locale)])))];
  return ok({ program: parsed.program, existingNames });
}

const importSchema = z.object({
  text: z.string().max(PROGRAM_FILE_MAX_BYTES),
  name: z.string().trim().min(2).max(80),
});

/** Programm aus der Datei im aktiven Verein anlegen. Die Datei wird dafür vollständig neu geprüft. */
export async function importProgramAction(input: { text: string; name: string }): Promise<ActionResult<{ id: string }>> {
  const ctx = await requirePermission("tenant.programs.manage");
  const t = getT(await getRequestLocale());
  if (!ctx.hasModule("scores")) return fail(t("exchange.prog.err.moduleOff"));
  const limited = throttle(`program-import:${ctx.tenant.id}`, 60, 60 * 60_000);
  if (limited) return fail(trMsg(t, limited));
  const checked = importSchema.safeParse(input);
  if (!checked.success) {
    return fail(checked.error.issues[0]?.path[0] === "name" ? t("exchange.prog.err.name") : t("exchange.prog.err.tooLarge", { kb: PROGRAM_FILE_MAX_KB }));
  }
  const parsed = parseProgramFile(checked.data.text);
  if (!parsed.ok) return fail(programFileErrorText(t, parsed.error));
  const p = parsed.program;
  const created = await db.program.create({
    data: {
      tenantId: ctx.tenant.id,
      createdById: ctx.user.id,
      name: checked.data.name,
      description: p.description ?? null,
      discipline: p.discipline,
      weaponNote: p.weaponNote ?? null,
      scoringMode: p.scoringMode,
      stagesJson: JSON.stringify(p.stages),
      officialKind: p.officialKind ?? null,
      passMinScore: p.passMinScore ?? null,
      passMaxZeros: p.passMaxZeros ?? null,
    },
    select: { id: true },
  });
  revalidatePath("/scores");
  revalidatePath("/scores/programs");
  return ok({ id: created.id }, t("exchange.prog.saved"));
}
