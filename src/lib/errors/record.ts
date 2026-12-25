import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { isNoise, safeError, safeRoute, type RawError } from "./sanitize";

export type ErrorSource = "SERVER" | "CLIENT";

/** Höchstens so viele verschiedene Fehler aus dem Browser (dort kann jeder etwas schicken). */
const MAX_CLIENT_GROUPS = 300;
/** Derselbe Fehler wird pro Prozess höchstens alle 5 s geschrieben, dazwischen nur gezählt. */
const WRITE_EVERY_MS = 5_000;
const MAX_TRACKED = 500;
const seen = new Map<string, { at: number; pending: number }>();

/** Fehler ins Betriebsprotokoll schreiben (gleiche zusammengefasst). Wirft nie. */
export async function recordError(source: ErrorSource, error: RawError, ctx: { route?: string | null; digest?: string | null } = {}): Promise<void> {
  try {
    if (isNoise(error)) return;
    const e = safeError(error);
    const route = safeRoute(ctx.route);
    const digest = ctx.digest && /^[\w@;:.-]{1,100}$/.test(ctx.digest) ? ctx.digest : null;
    const fingerprint = createHash("sha256").update([source, e.name, e.message.replace(/\d+/g, "#"), route].join("|")).digest("hex");

    const now = Date.now();
    const last = seen.get(fingerprint);
    if (last && now - last.at < WRITE_EVERY_MS) {
      last.pending++;
      return;
    }
    const n = 1 + (last?.pending ?? 0);
    if (seen.size >= MAX_TRACKED) seen.clear();
    seen.set(fingerprint, { at: now, pending: 0 });

    const at = new Date(now);
    const updated = await db.appError.updateMany({ where: { fingerprint }, data: { count: { increment: n }, lastAt: at, resolvedAt: null, ...(digest ? { digest } : {}), ...(e.stack ? { stack: e.stack } : {}) } });
    if (updated.count) return;
    if (source === "CLIENT" && (await db.appError.count({ where: { source } })) >= MAX_CLIENT_GROUPS) return;
    await db.appError.create({ data: { fingerprint, source, name: e.name, message: e.message, route, digest, stack: e.stack, count: n, firstAt: at, lastAt: at } });
  } catch (err) {
    // Datenbank weg oder zwei Prozesse gleichzeitig: Der Fehler steht trotzdem im Serverlog.
    console.error("[fehlerprotokoll] nicht gespeichert:", err instanceof Error ? err.message.slice(0, 200) : err);
  }
}

const DAY = 86_400_000;
/** Nach 90 Tagen ohne Wiederholung entfernen. */
export async function purgeOldErrors(now = new Date()): Promise<number> {
  return (await db.appError.deleteMany({ where: { lastAt: { lt: new Date(now.getTime() - 90 * DAY) } } })).count;
}
