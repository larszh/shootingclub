import "server-only";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { notify } from "@/lib/notify";

const DAY = 86_400_000;

/** Täglich: Gab es neue Fehler, erfährt es der Betreiber (einmal, nicht pro Fehler). */
export async function reportNewErrors(now = new Date()): Promise<number> {
  const n = await db.appError.count({ where: { resolvedAt: null, firstAt: { gte: new Date(now.getTime() - DAY) } } });
  if (!n) return 0;
  const admins = await db.user.findMany({ where: { isSuperAdmin: true, deletedAt: null }, select: { id: true } });
  const key = `club.errors.notify.${n === 1 ? "one" : "other"}`;
  await notify({
    tenantId: null, userIds: admins.map((a) => a.id), topic: "system", footer: "noClub", title: getT("de")(key, { n }), body: getT("de")("club.errors.notifyText"), url: "/super/errors",
    tag: "errors", dedupeKey: `errors:${now.toISOString().slice(0, 10)}`, i18n: { title: key, body: "club.errors.notifyText", vars: { n } },
  });
  return n;
}
