import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestLocale, getT } from "@/lib/i18n";
import { getAppContext } from "@/lib/tenant";
import { slugify } from "@/lib/utils";
import { buildProgramFile } from "@/modules/scores/program-exchange";

export const dynamic = "force-dynamic";

/**
 * Programm als JSON-Datei zum Weitergeben an andere Vereine (nur das Programm, keine Vereinsdaten).
 * Für Personen, die Programme verwalten; nur globale Programme und solche des aktiven Vereins.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const t = getT(await getRequestLocale());
  const error = (status: number, key: string) => new NextResponse(t(`exchange.prog.err.${key}`), { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" } });
  const user = await getCurrentUser();
  if (!user) return error(401, "notSignedIn");
  const ctx = await getAppContext();
  if (!ctx.tenant || !ctx.hasModule("scores")) return error(403, "moduleOff");
  if (!ctx.can("tenant.programs.manage")) return error(403, "noRight");

  const { id } = await params;
  const program = await db.program.findUnique({ where: { id } });
  if (!program || (program.tenantId && program.tenantId !== ctx.tenant.id)) return error(404, "notFound");
  const body = buildProgramFile(program);
  if (!body) return error(409, "broken");
  const filename = `programm-${slugify(program.name) || "export"}.json`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
