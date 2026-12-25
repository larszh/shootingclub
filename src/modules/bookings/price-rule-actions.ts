"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/tenant";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { getRequestLocale, getT } from "@/lib/i18n";
import { zurichToUtc } from "@/lib/time";
import { applyPriceFactor } from "@/modules/sharing/logic";
import { getBookingSettings, getResource } from "./queries";
import { maxPersonsFor, quoteWithRules, type PriceQuote } from "./pricing";
import { describeRule, moveInOrder, parseRuleInput, RULE_STATUSES, type Booker, type RuleData } from "./price-rules";
import { getPriceRule, listPriceRules, loadActivePriceRules } from "./price-rule-queries";
import { isCalendarDate, PERSONS_LIMIT } from "./types";

/** Verwaltungsrecht und aktives Modul «bookings» verlangen. */
async function requireRulesAdmin() {
  const ctx = await requirePermission("tenant.manage");
  if (!ctx.hasModule("bookings")) redirect("/?module=bookings");
  return { ctx, t: getT(await getRequestLocale()) };
}

function revalidateRules() {
  revalidatePath("/bookings");
  revalidatePath("/admin/bookings/prices");
}

/** Text der Regel für das Protokoll (immer Deutsch, wie alle Audit-Einträge). */
function auditDetail(r: RuleData, currency: string, resourceName: string | null) {
  return `«${r.name}»: ${describeRule(r, { t: getT("de"), locale: "de", currency, resourceName })}${r.isActive ? "" : " (ausgeschaltet)"}`;
}

/** Regel anlegen oder ändern. Bestehende Buchungen behalten ihren Preis. */
export async function savePriceRuleAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const { ctx, t } = await requireRulesAdmin();
  const str = (key: string) => {
    const v = formData.get(key);
    return typeof v === "string" ? v : "";
  };
  const id = str("id");
  const timed = str("timed") === "on";
  const parsed = parseRuleInput({
    name: str("name"),
    audience: str("audience"),
    resourceId: str("resourceId") || null,
    weekdays: formData.getAll("weekdays").map(Number),
    startTime: timed ? str("startTime") || null : null,
    endTime: timed ? str("endTime") || null : null,
    isActive: str("isActive") === "on",
    mode: str("mode"), percent: str("percent"), amount: str("amount"),
  });
  if (!parsed.ok) return fail(t(parsed.error));
  const { data } = parsed;
  const resource = data.resourceId ? await getResource(ctx.tenant.id, data.resourceId) : null;
  if (data.resourceId && !resource) return fail(t("bookings.rules.err.resource"));

  let savedId = id;
  if (id) {
    if (!(await getPriceRule(ctx.tenant.id, id))) return fail(t("bookings.rules.err.notFound"));
    await db.bookingPriceRule.updateMany({ where: { id, tenantId: ctx.tenant.id }, data });
  } else {
    // Neue Regeln kommen ans Ende: bestehende behalten ihren Vorrang.
    const last = await db.bookingPriceRule.aggregate({ where: { tenantId: ctx.tenant.id }, _max: { sortOrder: true } });
    savedId = (await db.bookingPriceRule.create({ data: { ...data, tenantId: ctx.tenant.id, sortOrder: (last._max.sortOrder ?? -1) + 1 } })).id;
  }
  const { currency } = await getBookingSettings(ctx.tenant.id);
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: id ? "booking.priceRule.update" : "booking.priceRule.create", entity: "BookingPriceRule", entityId: savedId, detail: auditDetail(data, currency, resource?.name ?? null) });
  revalidateRules();
  redirect("/admin/bookings/prices");
}

export async function setPriceRuleActiveAction(id: string, active: boolean): Promise<ActionResult> {
  const { ctx, t } = await requireRulesAdmin();
  const rule = typeof id === "string" ? await getPriceRule(ctx.tenant.id, id) : null;
  if (!rule) return fail(t("bookings.rules.err.notFound"));
  await db.bookingPriceRule.updateMany({ where: { id: rule.id, tenantId: ctx.tenant.id }, data: { isActive: active === true } });
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "booking.priceRule.update", entity: "BookingPriceRule", entityId: rule.id, detail: `«${rule.name}» ${active === true ? "eingeschaltet" : "ausgeschaltet"}` });
  revalidateRules();
  return ok(undefined, t(active === true ? "bookings.rules.msg.on" : "bookings.rules.msg.off", { name: rule.name }));
}

export async function movePriceRuleAction(id: string, direction: "up" | "down"): Promise<ActionResult> {
  const { ctx, t } = await requireRulesAdmin();
  if (typeof id !== "string" || (direction !== "up" && direction !== "down")) return fail(t("bookings.rules.err.invalid"));
  const found = await db.$transaction(async (tx) => {
    const rules = await listPriceRules(ctx.tenant.id, tx);
    const rule = rules.find((r) => r.id === id);
    if (!rule) return null;
    // Alle Positionen neu schreiben: gleiche oder lückenhafte Werte werden dabei bereinigt.
    const order = moveInOrder(rules.map((r) => r.id), id, direction);
    for (const [sortOrder, ruleId] of order.entries()) {
      if (rules.find((r) => r.id === ruleId)!.sortOrder !== sortOrder) await tx.bookingPriceRule.updateMany({ where: { id: ruleId, tenantId: ctx.tenant.id }, data: { sortOrder } });
    }
    return { name: rule.name, position: order.indexOf(id) + 1 };
  });
  if (!found) return fail(t("bookings.rules.err.notFound"));
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "booking.priceRule.update", entity: "BookingPriceRule", entityId: id, detail: `«${found.name}» auf Position ${found.position} verschoben` });
  revalidateRules();
  return ok();
}

export async function deletePriceRuleAction(id: string): Promise<ActionResult> {
  const { ctx, t } = await requireRulesAdmin();
  const rule = typeof id === "string" ? await getPriceRule(ctx.tenant.id, id) : null;
  if (!rule) return fail(t("bookings.rules.err.notFound"));
  await db.bookingPriceRule.deleteMany({ where: { id: rule.id, tenantId: ctx.tenant.id } });
  await audit({ tenantId: ctx.tenant.id, actorId: ctx.user.id, actorName: ctx.user.name, action: "booking.priceRule.delete", entity: "BookingPriceRule", entityId: rule.id, detail: `«${rule.name}» gelöscht` });
  revalidateRules();
  return ok(undefined, t("bookings.rules.msg.deleted", { name: rule.name }));
}

// ---------------------------------------------------------------------------
// Preis testen
// ---------------------------------------------------------------------------

const testSchema = z.object({
  /** Mitgliederstatus, «GUESTS» (ohne Konto) oder «partner:<Verein>». */
  who: z.string().min(1).max(60),
  resourceId: z.string().min(1).max(40),
  date: z.string().refine(isCalendarDate),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  durationMinutes: z.number().int().min(5).max(24 * 60),
  persons: z.number().int().min(1).max(PERSONS_LIMIT),
});
export type PriceTestInput = z.infer<typeof testSchema>;
export type PriceTestResult = { quote: PriceQuote; currency: string };

/** Preis für einen gedachten Fall, mit derselben Berechnung wie beim Buchen. Legt nichts an. */
export async function testPriceAction(input: PriceTestInput): Promise<ActionResult<PriceTestResult>> {
  const { ctx, t } = await requireRulesAdmin();
  const parsed = testSchema.safeParse(input);
  if (!parsed.success) return fail(t("bookings.rules.err.test"));
  const { who, resourceId, date, time, durationMinutes, persons } = parsed.data;
  const [settings, resource, rules] = await Promise.all([getBookingSettings(ctx.tenant.id), getResource(ctx.tenant.id, resourceId), loadActivePriceRules(ctx.tenant.id)]);
  if (!resource) return fail(t("bookings.rules.err.resource"));
  const option = (resource.durationOptions ?? settings.durationOptions).find((o) => o.minutes === durationMinutes);
  if (!option) return fail(t("bookings.err.durationUnavailable"));
  const max = maxPersonsFor(resource, settings);
  if (persons > max) return fail(t(max === 1 ? "bookings.err.maxPersonsOne" : "bookings.err.maxPersonsMany", { max }));

  let booker: Booker;
  let factor = 100;
  if (who.startsWith("partner:")) {
    const share = await db.resourceShare.findFirst({ where: { resourceId, guestTenantId: who.slice("partner:".length), resource: { tenantId: ctx.tenant.id } }, select: { priceFactorPercent: true } });
    if (!share) return fail(t("bookings.rules.err.notShared"));
    booker = { kind: "PARTNER" };
    factor = share.priceFactorPercent;
  } else if (who === "GUESTS") {
    booker = { kind: "GUEST" };
  } else {
    if (!(RULE_STATUSES as readonly string[]).includes(who)) return fail(t("bookings.rules.err.invalid"));
    booker = { kind: "MEMBER", status: who };
  }
  const quote = applyPriceFactor(quoteWithRules(option, { resourceId, startsAt: zurichToUtc(date, time), persons, booker }, settings, rules), factor, t);
  return ok({ quote, currency: settings.currency });
}
