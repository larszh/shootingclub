/**
 * Preisregeln für Reservationen («Junioren gratis», «Werktags bis 17 Uhr 50 %»): reine Logik ohne
 * Server-Abhängigkeiten (Client, Server und Tests).
 *
 * Es gilt die erste passende aktive Regel (sortOrder). Sie ersetzt den Grundpreis; danach folgen wie
 * bisher Spontan-Rabatt und, bei Partnervereinen, der Partnertarif. Massgebend sind Beginn der
 * Buchung (Schweizer Zeit), Ressource und wer bucht.
 */
import { z } from "zod";
import { zurichParts } from "../../lib/time";
import { formatMoney } from "../../lib/money";
import type { TFunction } from "../../lib/i18n/core";
import { normalizeRange, timeToMinutes } from "./opening-hours";
import { formatWeekdaysCsv, parseWeekdays } from "./series";
import { weekdaysLabelL } from "./i18n";

/** Mitgliederstatus, nach denen eine Regel unterscheiden kann (ohne LEFT und PENDING: kein Zugang). */
export const RULE_STATUSES = ["ACTIVE", "JUNIOR", "PASSIVE", "HONORARY", "SUPPORTER"] as const;
export const RULE_AUDIENCES = ["ALL", "MEMBERS", ...RULE_STATUSES, "PARTNERS", "GUESTS"] as const;
export type RuleAudience = (typeof RULE_AUDIENCES)[number];

/** Höchster Prozentsatz (z.B. 150 = Zuschlag am Wochenende). */
export const RULE_PERCENT_MAX = 500;
const FIXED_MAX_CENTS = 100_000_00;

/** Wirkung einer Regel auf den Grundpreis. */
export type RuleEffect = { kind: string; value: number };

export type PriceRule = RuleEffect & {
  id: string; name: string;
  resourceId: string | null;
  audience: string;
  /** ISO-Tage als CSV (1 = Mo … 7 = So); null = alle Tage. */
  weekdays: string | null;
  startTime: string | null;
  endTime: string | null;
  isActive: boolean;
  sortOrder: number;
};

/**
 * Wer bucht: Mitglied des Vereins mit seinem Status (null = keine Mitgliedschaft, z.B. Plattform-Admin)
 * oder Mitglied eines Partnervereins über eine gemeinsame Anlage oder jemand ohne Konto über den öffentlichen Link.
 */
export type Booker = { kind: "MEMBER"; status: string | null } | { kind: "PARTNER" } | { kind: "GUEST" };

export type PriceContext = { resourceId: string; startsAt: Date; booker: Booker };

function audienceMatches(audience: string, booker: Booker) {
  if (audience === "ALL") return true;
  if (booker.kind === "PARTNER") return audience === "PARTNERS";
  if (booker.kind === "GUEST") return audience === "GUESTS";
  if (!booker.status) return false;
  return audience === "MEMBERS" || (audience === booker.status && (RULE_STATUSES as readonly string[]).includes(audience));
}

export function ruleMatches(rule: PriceRule, ctx: PriceContext): boolean {
  if (!rule.isActive) return false;
  if (rule.resourceId && rule.resourceId !== ctx.resourceId) return false;
  if (!audienceMatches(rule.audience, ctx.booker)) return false;
  const at = zurichParts(ctx.startsAt);
  if (rule.weekdays && !parseWeekdays(rule.weekdays).includes(at.weekday === 0 ? 7 : at.weekday)) return false;
  const minute = timeToMinutes(at.timeStr);
  if (rule.startTime && minute < timeToMinutes(rule.startTime)) return false;
  if (rule.endTime && minute >= timeToMinutes(rule.endTime)) return false;
  return true;
}

/** Erste passende aktive Regel nach sortOrder (bei Gleichstand die Reihenfolge der Liste) oder null. */
export function findPriceRule<T extends PriceRule>(rules: readonly T[], ctx: PriceContext): T | null {
  return [...rules].sort((a, b) => a.sortOrder - b.sortOrder).find((r) => ruleMatches(r, ctx)) ?? null;
}

/** Auf 5 Rappen runden (kleinste Münze, sonst nicht bar zahlbar). */
export function roundTo5(cents: number) {
  return Math.round(cents / 5) * 5;
}

/** Grundpreis nach der Regel, Prozente auf 5 Rappen gerundet, nie negativ. */
export function applyPriceRuleCents(baseCents: number, rule: RuleEffect): number {
  const cents = rule.kind === "FIXED" ? rule.value : roundTo5((baseCents * rule.value) / 100);
  return Number.isFinite(cents) ? Math.max(0, Math.round(cents)) : Math.max(0, baseCents);
}

/** Reihenfolge nach «nach oben» / «nach unten»; unverändert am Rand oder bei unbekannter id. */
export function moveInOrder(ids: readonly string[], id: string, direction: "up" | "down"): string[] {
  const next = [...ids];
  const from = next.indexOf(id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= next.length) return next;
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

// ---------------------------------------------------------------------------
// Eingabe
// ---------------------------------------------------------------------------

const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
const endTimeRe = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;

/** Meldungen sind Wörterbuch-Schlüssel. */
const ruleInputSchema = z.object({
  name: z.string().trim().min(2, "bookings.rules.err.name").max(80, "bookings.rules.err.name"),
  audience: z.enum(RULE_AUDIENCES, "bookings.rules.err.invalid"),
  resourceId: z.string().max(40, "bookings.rules.err.invalid").nullable(),
  weekdays: z.array(z.literal([1, 2, 3, 4, 5, 6, 7], "bookings.rules.err.invalid")),
  startTime: z.string().regex(timeRe, "bookings.rules.err.time").nullable(),
  endTime: z.string().regex(endTimeRe, "bookings.rules.err.time").nullable(),
  isActive: z.boolean(),
});

/** Preisart im Formular: «Gratis» wird als 0 % gespeichert. */
export type RuleMode = "FREE" | "PERCENT" | "FIXED";
export function ruleMode(e: RuleEffect): RuleMode {
  if (e.value === 0) return "FREE";
  return e.kind === "FIXED" ? "FIXED" : "PERCENT";
}

/** Betrag wie eingetippt («15», «15.50», «15,5», «15.–», «CHF 1'200.–») in Rappen; null = unlesbar. */
export function parseAmount(input: string): number | null {
  const clean = input.replace(/CHF|EUR|Fr\.?|['’\s]/gi, "").replace(/[.,][–-]+$/, "");
  if (!/^\d+([.,]\d{0,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean.replace(",", ".")) * 100);
  return cents <= FIXED_MAX_CENTS ? cents : null;
}

/** Wirkung aus dem Formular; string = Wörterbuch-Schlüssel der Fehlermeldung. */
export function parseEffect(mode: string, percent: string, amount: string): RuleEffect | string {
  if (mode === "FREE") return { kind: "PERCENT", value: 0 };
  if (mode === "PERCENT") {
    const txt = percent.replace(/[%\s]/g, "");
    const n = Number(txt);
    return /^\d{1,3}$/.test(txt) && n <= RULE_PERCENT_MAX ? { kind: "PERCENT", value: n } : "bookings.rules.err.percent";
  }
  if (mode === "FIXED") {
    const cents = parseAmount(amount);
    return cents === null ? "bookings.rules.err.amount" : { kind: "FIXED", value: cents };
  }
  return "bookings.rules.err.invalid";
}

export type RuleData = Omit<PriceRule, "id" | "sortOrder">;
export type RuleInput = {
  name: string; audience: string; resourceId: string | null; weekdays: number[];
  startTime: string | null; endTime: string | null; isActive: boolean;
  mode: string; percent: string; amount: string;
};

/**
 * Formulareingabe prüfen und vereinheitlichen: alle Tage = null, ganzer Tag = null, Behelfszeiten
 * wie 23:59 auf 24:00 (wie bei den Öffnungszeiten). Fehler als Wörterbuch-Schlüssel.
 */
export function parseRuleInput(input: RuleInput): { ok: true; data: RuleData } | { ok: false; error: string } {
  const parsed = ruleInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "bookings.rules.err.invalid" };
  const effect = parseEffect(input.mode, input.percent, input.amount);
  if (typeof effect === "string") return { ok: false, error: effect };
  const r = parsed.data;
  const [start, end] = normalizeRange([r.startTime ?? "00:00", r.endTime ?? "24:00"]);
  if (timeToMinutes(end) <= timeToMinutes(start)) return { ok: false, error: "bookings.rules.err.timeOrder" };
  const days = parseWeekdays(r.weekdays.join(","));
  return {
    ok: true,
    data: {
      name: r.name, audience: r.audience, resourceId: r.resourceId || null,
      weekdays: days.length === 0 || days.length === 7 ? null : formatWeekdaysCsv(days),
      startTime: start === "00:00" ? null : start,
      endTime: end === "24:00" ? null : end,
      isActive: r.isActive, kind: effect.kind, value: effect.value,
    },
  };
}

// ---------------------------------------------------------------------------
// Beschreibung in Alltagssprache
// ---------------------------------------------------------------------------

export function audienceLabel(audience: string, t: TFunction) {
  return (RULE_AUDIENCES as readonly string[]).includes(audience) ? t(`bookings.rules.who.${audience}`) : audience;
}

/** «Mo–Fr», «Sa, So», «Mo–Mi, Fr»: ab drei Tagen in Folge als Bereich. */
export function weekdayRangesLabel(csv: string, locale: string | null | undefined): string {
  const runs: number[][] = [];
  for (const d of parseWeekdays(csv)) {
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === d - 1) last.push(d);
    else runs.push([d]);
  }
  const name = (d: number) => weekdaysLabelL([d], locale);
  return runs.map((r) => (r.length > 2 ? `${name(r[0]!)}–${name(r[r.length - 1]!)}` : r.map(name).join(", "))).join(", ");
}

function timesLabel(r: Pick<PriceRule, "startTime" | "endTime">, t: TFunction) {
  if (r.startTime && r.endTime) return `${r.startTime}–${r.endTime}`;
  if (r.startTime) return t("bookings.rules.timeFrom", { time: r.startTime });
  if (r.endTime) return t("bookings.rules.timeUntil", { time: r.endTime });
  return "";
}

export function effectLabel(e: RuleEffect, currency: string, t: TFunction) {
  if (e.value === 0) return t("bookings.rules.effect.free");
  if (e.kind === "FIXED") return t("bookings.rules.effect.fixed", { price: formatMoney(e.value, currency) });
  return e.value === 100 ? t("bookings.rules.effect.same") : t("bookings.rules.effect.percent", { percent: e.value });
}

/** Regel als Satz: «Junioren, Mo–Fr 08:00–17:00: 50 % des Grundpreises». */
export function describeRule(r: RuleEffect & Pick<PriceRule, "audience" | "weekdays" | "startTime" | "endTime">, o: { t: TFunction; locale: string | null | undefined; currency: string; resourceName: string | null }) {
  const when = [r.weekdays ? weekdayRangesLabel(r.weekdays, o.locale) : "", timesLabel(r, o.t)].filter(Boolean).join(" ");
  const subject = [audienceLabel(r.audience, o.t), o.resourceName, when].filter(Boolean).join(", ");
  return o.t("bookings.rules.sentence", { subject, effect: effectLabel(r, o.currency, o.t) });
}
