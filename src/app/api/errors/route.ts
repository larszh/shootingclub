import { clientIp, throttle } from "@/lib/auth";
import { recordError } from "@/lib/errors/record";

export const dynamic = "force-dynamic";

const MAX_BODY = 8_000;
const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/** Fehler aus dem Browser (auch ohne Anmeldung, z.B. auf Buchungsseiten). Antwortet immer gleich. */
export async function POST(req: Request) {
  // Nur eigene Seiten: verhindert, dass fremde Seiten das Protokoll über Besucher füllen
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done();
  if (throttle(`client-error:${await clientIp()}`, 20, 10 * 60_000) || throttle("client-error:all", 600, 10 * 60_000)) return done();
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return done();
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return done();
    const b = JSON.parse(text) as Record<string, unknown>;
    // recordError säubert nochmals: dem Browser wird nichts geglaubt
    await recordError("CLIENT", { name: b.name, message: b.message, stack: b.stack }, { route: typeof b.route === "string" ? b.route : null });
  } catch {
    // Unlesbare Meldung: ignorieren
  }
  return done();
}
