"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { throttle } from "@/lib/auth";
import { db } from "@/lib/db";
import { safeRoute } from "@/lib/errors/sanitize";
import { getRequestLocale, getT } from "@/lib/i18n";
import { notify } from "@/lib/notify";
import { getAppContext, requireSuperAdmin } from "@/lib/tenant";
import { describeUserAgent } from "@/lib/user-agent";
import { FEEDBACK_KINDS, FEEDBACK_MAX } from "./types";

const tr = async () => getT(await getRequestLocale());

const sendSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  message: z.string().trim().min(5).max(FEEDBACK_MAX),
  from: z.string().max(500),
  code: z.string().max(100),
});

/** Meldung an den Betreiber. Mitgeschickt werden Verein, Seite (ohne IDs) und Gerät, das steht auch im Formular. */
export async function sendFeedbackAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  const t = await tr();
  const parsed = sendSchema.safeParse({ kind: fd.get("kind"), message: fd.get("message") ?? "", from: fd.get("from") ?? "", code: fd.get("code") ?? "" });
  if (!parsed.success) return fail(t("club.feedback.err.short"), { message: t("club.feedback.err.short") });
  if (throttle(`feedback:${ctx.user.id}`, 10, 24 * 60 * 60_000)) return fail(t("club.feedback.err.many"));
  const { kind, message, from, code } = parsed.data;
  const f = await db.feedback.create({
    data: {
      tenantId: ctx.tenant?.id ?? null, userId: ctx.user.id, kind, message,
      path: safeRoute(from), device: describeUserAgent((await headers()).get("user-agent")),
      errorCode: /^[\w@;:.-]{1,100}$/.test(code) ? code : null,
    },
    select: { id: true },
  });
  const admins = await db.user.findMany({ where: { isSuperAdmin: true, deletedAt: null }, select: { id: true } });
  await notify({
    tenantId: null, userIds: admins.map((a) => a.id).filter((id) => id !== ctx.user.id), topic: "system", footer: "noClub",
    title: getT("de")(`club.feedback.notify.${kind}`), body: message.slice(0, 300), url: "/super/feedback", tag: `feedback:${f.id}`,
    i18n: { title: `club.feedback.notify.${kind}` },
  });
  revalidatePath("/help/feedback");
  return ok(undefined, t("club.feedback.sent"));
}

export async function replyFeedbackAction(id: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireSuperAdmin();
  const t = await tr();
  const reply = String(fd.get("reply") ?? "").trim().slice(0, FEEDBACK_MAX);
  if (reply.length < 2) return fail(t("club.feedback.err.short"));
  const f = await db.feedback.findUnique({ where: { id: String(id) }, select: { id: true, userId: true } });
  if (!f) return fail(t("club.feedback.err.gone"));
  await db.feedback.update({ where: { id: f.id }, data: { reply, repliedAt: new Date(), status: "DONE" } });
  if (f.userId) {
    await notify({
      tenantId: null, userIds: [f.userId], topic: "system", footer: "noClub", title: getT("de")("club.feedback.notify.reply"), body: reply, url: "/help/feedback",
      tag: `feedback:${f.id}`, i18n: { title: "club.feedback.notify.reply" },
    });
  }
  await audit({ actorId: user.id, actorName: user.name, action: "feedback.reply", entity: "Feedback", entityId: f.id });
  revalidatePath("/super/feedback");
  return ok(undefined, t("club.feedback.replied"));
}

export async function setFeedbackDoneAction(id: string, done: boolean): Promise<ActionResult> {
  await requireSuperAdmin();
  const t = await tr();
  const res = await db.feedback.updateMany({ where: { id: String(id) }, data: { status: done ? "DONE" : "OPEN" } });
  if (!res.count) return fail(t("club.feedback.err.gone"));
  revalidatePath("/super/feedback");
  return ok(undefined, t(done ? "club.feedback.markedDone" : "club.feedback.reopened"));
}

/** Fehler als behoben markieren. Tritt er wieder auf, erscheint er von selbst wieder. */
export async function resolveErrorAction(id: string): Promise<ActionResult> {
  await requireSuperAdmin();
  const t = await tr();
  await db.appError.updateMany({ where: { id: String(id), resolvedAt: null }, data: { resolvedAt: new Date() } });
  revalidatePath("/super/errors");
  return ok(undefined, t("club.errors.resolved"));
}
