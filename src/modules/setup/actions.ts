"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ok, type ActionResult } from "@/lib/action-result";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requirePermission } from "@/lib/tenant";

/** Karte auf der Startseite für alle Admins des Vereins aus- oder wieder einblenden. */
export async function setSetupHiddenAction(hidden: boolean): Promise<ActionResult> {
  const ctx = await requirePermission("tenant.manage");
  const t = getT(await getRequestLocale());
  await db.tenant.update({ where: { id: ctx.tenant.id }, data: { setupDismissedAt: hidden ? new Date() : null } });
  revalidatePath("/");
  revalidatePath("/admin/setup");
  return ok(undefined, t(hidden ? "club.setup.hiddenMsg" : "club.setup.shownMsg"));
}
