"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { getRequestLocale, getT } from "@/lib/i18n";
import { formatMoneyLocale } from "@/lib/i18n/core";
import { requirePermission } from "@/lib/tenant";
import { getTenantPayment, refundPayment, resolveRefund, type RefundOutcome } from "./refund";
import { refundableCents } from "./refund-rules";

async function requirePaymentsAdmin() {
  const ctx = await requirePermission("tenant.manage");
  if (!ctx.hasModule("bookings") && !ctx.hasModule("billing")) redirect("/?module=bookings");
  return ctx;
}

const amountSchema = z.string().trim().max(20).regex(/^[\d'’ ]+([.,]\d{1,2})?$/);

export async function refundPaymentAction(paymentId: string, fd: FormData): Promise<ActionResult> {
  const ctx = await requirePaymentsAdmin();
  const locale = await getRequestLocale();
  const t = getT(locale);
  const p = await getTenantPayment(ctx.tenant.id, String(paymentId));
  if (!p) return fail(t("club.refund.err.notFound"));
  const parsed = amountSchema.safeParse(fd.get("amount"));
  const cents = parsed.success ? Math.round(Number(parsed.data.replace(/['’ ]/g, "").replace(",", ".")) * 100) : 0;
  const res = await refundPayment({ tenantId: ctx.tenant.id, paymentId: p.id, amountCents: cents, reason: String(fd.get("reason") ?? "").trim(), actor: ctx.user });
  refresh(p.id, p.bookingId);
  if (res.ok) return ok(undefined, t("club.refund.done", { amount: formatMoneyLocale(cents, locale, p.currency) }));
  return failure(res, t, formatMoneyLocale(refundableCents(p, p.refunds), locale, p.currency));
}

export async function resolveRefundAction(refundId: string, done: boolean): Promise<ActionResult> {
  const ctx = await requirePaymentsAdmin();
  const t = getT(await getRequestLocale());
  const res = await resolveRefund({ tenantId: ctx.tenant.id, refundId: String(refundId), done: done === true, actor: ctx.user });
  if (!res.ok) return failure(res, t, "");
  revalidatePath("/admin/bookings/payments", "layout");
  revalidatePath("/admin/billing", "layout");
  return ok(undefined, t("club.refund.saved"));
}

function failure(res: Extract<RefundOutcome, { ok: false }>, t: ReturnType<typeof getT>, max: string): ActionResult {
  const text = t(`club.refund.err.${res.code}`, { detail: res.detail ?? "", max });
  return fail(text, res.code === "amount" ? { amount: text } : undefined);
}

function refresh(paymentId: string, bookingId: string | null) {
  revalidatePath(`/admin/bookings/payments/${paymentId}`);
  revalidatePath("/admin/bookings/payments");
  revalidatePath("/admin/billing", "layout");
  revalidatePath("/payments");
  if (bookingId) revalidatePath(`/bookings/${bookingId}`);
}
