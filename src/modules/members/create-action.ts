"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { throttle } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestLocale, getT } from "@/lib/i18n";
import { lfail as fail, lok as ok } from "@/lib/i18n/extra/admin1/action-result";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/tenant";
import { createInvitation, sendSetPasswordMail } from "@/modules/core/invitations";
import { createMember, findSimilarMember, type SimilarMember } from "./create-service";
import { newMemberSchema } from "./schema";

export type CreateMemberResult =
  | { kind: "created"; membershipId: string; name: string }
  | { kind: "invited"; mailed: boolean }
  | { kind: "similar"; similar: SimilarMember };

/** Mitglied von Hand erfassen, auch ohne E-Mail. Die Zugangsmail geht nur auf Wunsch raus. */
export async function createMemberAction(_prev: ActionResult<CreateMemberResult> | null, fd: FormData): Promise<ActionResult<CreateMemberResult>> {
  const ctx = await requirePermission("members.manage");
  const t = getT(await getRequestLocale());
  const raw = Object.fromEntries(["name", "email", "phone", "birthDate", "street", "zip", "city", "memberNumber", "joinedAt", "feeCategoryId"].map((k) => [k, fd.get(k) ?? ""]));
  const parsed = newMemberSchema.safeParse({ ...raw, status: fd.get("status") ?? "ACTIVE" });
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
    return fail(parsed.error.issues[0]?.message ?? "Bitte Eingaben prüfen.", fe);
  }
  const v = parsed.data;
  if (v.status === "LEFT") return fail("Ungültiger Status");
  const limited = throttle(`members-create:${ctx.tenant.id}`, 300, 60 * 60_000);
  if (limited) return fail(limited);
  if (v.feeCategoryId && !(await db.feeCategory.findFirst({ where: { id: v.feeCategoryId, tenantId: ctx.tenant.id }, select: { id: true } }))) return fail("Beitragskategorie nicht gefunden.");

  const similar = await findSimilarMember(ctx.tenant.id, v);
  // Gleiche E-Mail ist immer dieselbe Person; beim Namen oder der Nummer entscheidet der Vorstand.
  if (similar && (similar.reason === "email" || fd.get("force") !== "1")) return ok({ kind: "similar", similar });

  const sendMail = !!v.email && fd.get("sendMail") === "on";
  const actor = { tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name };
  if (v.email) {
    const account = await db.user.findUnique({ where: { email: v.email }, select: { deletedAt: true } });
    if (account?.deletedAt) return fail(t("club.newmem.err.deleted"), { email: t("club.newmem.err.deleted") });
    if (account) {
      // Konto aus einem anderen Verein: nie direkt verknüpfen, die Person nimmt die Einladung selbst an.
      const inv = await createInvitation({ tenantId: ctx.tenant.id, email: v.email, name: v.name, role: "MEMBER", invitedById: ctx.user.id, sendMail });
      await audit({ ...actor, action: "member.invite", entity: "Invitation", entityId: inv.id, detail: "Einladung als Mitglied" });
      revalidatePath("/admin/members", "layout");
      return ok({ kind: "invited", mailed: sendMail });
    }
  }

  let created: { userId: string; membershipId: string };
  try {
    created = await createMember(ctx.tenant.id, v);
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return fail("Diese E-Mail gehört bereits zu einem anderen Konto.", { email: "Bereits vergeben" });
    throw e;
  }
  await audit({ ...actor, action: "member.create", entity: "Membership", entityId: created.membershipId, detail: `${v.name} von Hand erfasst` });
  let mailFailed = false;
  if (sendMail) {
    try {
      await sendSetPasswordMail(created.userId, ctx.tenant.id);
    } catch (e) {
      mailFailed = true;
      console.error("Zugangsmail nach dem Erfassen fehlgeschlagen:", (e as Error).message);
    }
  }
  revalidatePath("/admin/members", "layout");
  revalidatePath("/members");
  revalidatePath("/admin/billing");
  return ok({ kind: "created", membershipId: created.membershipId, name: v.name }, t(mailFailed ? "club.newmem.savedMailFailed" : sendMail ? "club.newmem.savedMail" : "club.newmem.saved", { name: v.name }));
}
