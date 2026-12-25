"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requireModule } from "@/lib/tenant";
import { purgeTrash, restoreMatch } from "./trash";

export async function restoreMatchAction(trashId: string): Promise<ActionResult> {
  const ctx = await requireModule("scores");
  const t = getT(await getRequestLocale());
  const res = await restoreMatch(ctx, String(trashId));
  if (!res.ok) return fail(t(`club.trash.err.${res.code}`));
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "match.restore", entity: "Match", entityId: res.matchId });
  revalidatePath("/scores", "layout");
  redirect(`/scores/matches/${res.matchId}`);
}

export async function purgeTrashAction(trashId: string): Promise<ActionResult> {
  const ctx = await requireModule("scores");
  const t = getT(await getRequestLocale());
  if (!(await purgeTrash(ctx, String(trashId)))) return fail(t("club.trash.err.gone"));
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "match.purge", entity: "TrashItem", entityId: String(trashId) });
  revalidatePath("/scores/trash");
  return ok(undefined, t("club.trash.purged"));
}
