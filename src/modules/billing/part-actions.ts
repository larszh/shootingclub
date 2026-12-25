"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { getRequestLocale, getT } from "@/lib/i18n";
import { formatMoneyLocale } from "@/lib/i18n/core";
import { formatMoney, parseMoneyToCents } from "@/lib/money";
import { todayZurich, zurichToUtc } from "@/lib/time";
import { requireBillingAdmin } from "./guard";
import { recordPartPayment, removePartPayment } from "./part-payments";
import { PART_METHODS } from "./part-types";

const schema = z.object({
  amount: z.string().trim().regex(/^[\d'’ ]{1,12}([.,]\d{1,2})?$/),
  date: z.string().regex(/^20\d{2}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d),
  method: z.enum(PART_METHODS),
  note: z.string().trim().max(150),
});

function refresh() {
  for (const p of ["/admin/billing", "/admin/payments", "/billing", "/payments"]) revalidatePath(p, "layout");
}

export async function addPartPaymentAction(invoiceId: string, fd: FormData): Promise<ActionResult> {
  const ctx = await requireBillingAdmin();
  const locale = await getRequestLocale();
  const t = getT(locale);
  const parsed = schema.safeParse({ amount: fd.get("amount"), date: fd.get("date"), method: fd.get("method"), note: String(fd.get("note") ?? "") });
  if (!parsed.success) {
    const fields = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), t(`club.part.err.${String(i.path[0]) === "date" ? "date" : String(i.path[0]) === "amount" ? "amountFormat" : "input"}`)]));
    return fail(t("club.part.err.input"), fields);
  }
  const { date, method, note } = parsed.data;
  if (date > todayZurich()) return fail(t("club.part.err.date"), { date: t("club.part.err.date") });
  const amountCents = parseMoneyToCents(parsed.data.amount);
  const res = await recordPartPayment(ctx.tenant.id, String(invoiceId), { amountCents, paidAt: zurichToUtc(date, "12:00"), method, note, actor: ctx.user });
  if (!res.ok) {
    if (res.code !== "amount") return fail(t(`club.part.err.${res.code}`));
    const text = t("club.part.err.amount", { max: formatMoneyLocale(res.openCents ?? 0, locale) });
    return fail(text, { amount: text });
  }
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "billing.part_payment.add", entity: "FeeInvoice", entityId: String(invoiceId), detail: `${formatMoney(amountCents)} (${method}, ${date})` });
  refresh();
  return ok(undefined, t(res.closed ? "club.part.closed" : "club.part.added"));
}

export async function removePartPaymentAction(partId: string): Promise<ActionResult> {
  const ctx = await requireBillingAdmin();
  const t = getT(await getRequestLocale());
  const res = await removePartPayment(ctx.tenant.id, String(partId));
  if (!res.ok) return fail(t(`club.part.err.${res.code}`));
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "billing.part_payment.remove", entity: "FeeInvoice", entityId: res.invoiceId!, detail: formatMoney(res.amountCents ?? 0) });
  refresh();
  return ok(undefined, t("club.part.removed"));
}
