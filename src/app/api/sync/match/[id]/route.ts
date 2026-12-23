import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getAppContext } from "@/lib/tenant";
import { liveMatchState } from "@/modules/scores/live-match";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

/**
 * Laufende Aktualisierung eines offenen Durchgangs: `?v=<Version>` liefert nur dann die Schüsse,
 * wenn sich seit dieser Version etwas geändert hat. Nur lesend, Zugriff wie auf die Durchgangsseite.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401, headers });
  const ctx = await getAppContext();
  const { id } = await params;
  if (!ctx.tenant || !ctx.hasModule("scores") || id.length > 64) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404, headers });
  const state = await liveMatchState({ ...ctx, tenant: ctx.tenant }, id, req.nextUrl.searchParams.get("v"));
  if (!state) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404, headers });
  return NextResponse.json(state, { headers });
}
