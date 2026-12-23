"use client";

import { useActionState, useState } from "react";
import { savePriceRuleAction } from "@/modules/bookings/price-rule-actions";
import { describeRule, parseEffect, parseRuleInput, RULE_AUDIENCES, ruleMode, type PriceRule, type RuleMode } from "@/modules/bookings/price-rules";
import { ISO_WEEKDAYS, parseWeekdays } from "@/modules/bookings/series";
import { weekdaysLabelL } from "@/modules/bookings/i18n";
import { useLocale, useT } from "@/components/locale";
import { Alert, Card, Field, Input, Select } from "@/components/ui";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { Segmented, Switch } from "@/components/ui/controls";
import { cn } from "@/lib/utils";

const MODES: RuleMode[] = ["FREE", "PERCENT", "FIXED"];

/** Preisregel anlegen oder bearbeiten, mit laufender Vorschau in Worten. */
export function PriceRuleForm({ rule, resources, currency }: { rule: PriceRule | null; resources: Array<{ id: string; name: string }>; currency: string }) {
  const t = useT();
  const locale = useLocale();
  const [state, action, pending] = useActionState(savePriceRuleAction, null);
  const [name, setName] = useState(rule?.name ?? "");
  const [audience, setAudience] = useState(rule?.audience ?? "ALL");
  const [resourceId, setResourceId] = useState(rule?.resourceId ?? "");
  const [weekdays, setWeekdays] = useState<number[]>(parseWeekdays(rule?.weekdays));
  const [timed, setTimed] = useState(!!(rule?.startTime || rule?.endTime));
  const [start, setStart] = useState(rule ? rule.startTime ?? "00:00" : "08:00");
  // «24:00» kennt das Zeitfeld nicht; 00:00 als Ende meint Mitternacht (wie bei den Öffnungszeiten).
  const [end, setEnd] = useState(rule ? (rule.endTime ?? "24:00") : "17:00");
  const [mode, setMode] = useState<RuleMode>(rule ? ruleMode(rule) : "FREE");
  const [percent, setPercent] = useState(rule?.kind === "PERCENT" && rule.value > 0 ? String(rule.value) : "50");
  const [amount, setAmount] = useState(rule?.kind === "FIXED" && rule.value > 0 ? (rule.value / 100).toFixed(2) : "");
  const [isActive, setIsActive] = useState(rule?.isActive ?? true);

  const toggleDay = (d: number) => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d].sort()));

  // Gleiche Prüfung wie auf dem Server. Der Name fehlt beim Ausfüllen zuerst und zählt für die Vorschau nicht.
  const parsed = parseRuleInput({
    name: "Vorschau", audience, resourceId: resourceId || null, weekdays,
    startTime: timed ? start || null : null, endTime: timed ? end || null : null, isActive, mode, percent, amount,
  });
  const effect = parseEffect(mode, percent, amount);
  const amountMissing = mode === "FIXED" && !amount.trim();

  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-5">
      {rule ? <input type="hidden" name="id" value={rule.id} /> : null}
      {weekdays.map((d) => <input key={d} type="hidden" name="weekdays" value={d} />)}
      {timed ? <><input type="hidden" name="startTime" value={start} /><input type="hidden" name="endTime" value={end} /></> : null}

      <Card className="animate-rise p-4 space-y-4">
        <Field label={t("bookings.rules.f.name")} hint={t("bookings.rules.f.nameHint")}>
          <Input name="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} placeholder={t("bookings.rules.f.namePh")} />
        </Field>
        <Field label={t("bookings.rules.f.audience")}>
          <Select name="audience" value={audience} onChange={(e) => setAudience(e.target.value)}>
            {RULE_AUDIENCES.map((a) => <option key={a} value={a}>{t(`bookings.rules.who.${a}`)}</option>)}
          </Select>
        </Field>
        <Field label={t("bookings.rules.f.resource")}>
          <Select name="resourceId" value={resourceId} onChange={(e) => setResourceId(e.target.value)}>
            <option value="">{t("bookings.rules.f.allResources")}</option>
            {resources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>
      </Card>

      <Card className="animate-rise p-4 space-y-4">
        <div>
          <span className="block text-sm font-medium text-ink-2 mb-1.5">{t("bookings.rules.f.weekdays")}</span>
          <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={t("bookings.rules.f.weekdays")}>
            {ISO_WEEKDAYS.map((d) => (
              <button key={d} type="button" aria-pressed={weekdays.includes(d)} aria-label={weekdaysLabelL([d], locale, true)} onClick={() => toggleDay(d)}
                className={cn("press h-11 rounded-control border text-sm font-medium", weekdays.includes(d) ? "bg-ink text-bg border-ink" : "bg-surface border-line text-ink-2")}>
                {weekdaysLabelL([d], locale)}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-ink-3">{t("bookings.rules.f.weekdaysHint")}</p>
        </div>
        <Switch name="timed" checked={timed} onChange={setTimed} label={t("bookings.rules.f.timed")} description={t("bookings.rules.f.timedHint")} />
        {timed ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("bookings.rules.f.start")}><Input type="time" step={300} value={start} onChange={(e) => setStart(e.target.value)} required /></Field>
            <Field label={t("bookings.rules.f.end")}><Input type="time" step={300} value={end === "24:00" ? "00:00" : end} onChange={(e) => setEnd(e.target.value === "00:00" ? "24:00" : e.target.value)} required /></Field>
          </div>
        ) : null}
      </Card>

      <Card className="animate-rise p-4 space-y-4">
        <h3 className="font-semibold">{t("bookings.rules.f.price")}</h3>
        <Segmented name="mode" label={t("bookings.rules.f.price")} value={mode} onChange={setMode} options={MODES.map((m) => ({ value: m, label: t(`bookings.rules.f.mode.${m}`) }))} />
        {mode === "PERCENT" ? (
          <Field label={t("bookings.rules.f.percent")} hint={t("bookings.rules.f.percentHint")}>
            <Input name="percent" inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value)} required />
          </Field>
        ) : mode === "FIXED" ? (
          <Field label={t("bookings.rules.f.amount", { currency })} hint={t("bookings.rules.f.amountHint")}>
            <Input name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" required />
          </Field>
        ) : null}
      </Card>

      <Card className="animate-rise p-4 space-y-4">
        <div aria-live="polite">
          <div className="text-xs font-semibold uppercase tracking-wider text-ink-3">{t("bookings.rules.f.preview")}</div>
          <p className={cn("mt-1 text-[15px]", parsed.ok ? "font-medium" : "text-ink-3")}>
            {parsed.ok
              ? describeRule(parsed.data, { t, locale, currency, resourceName: resources.find((r) => r.id === resourceId)?.name ?? null })
              : amountMissing ? "–" : t(typeof effect === "string" ? effect : parsed.error)}
          </p>
        </div>
        <Switch name="isActive" checked={isActive} onChange={setIsActive} label={t("bookings.rules.f.active")} />
      </Card>

      {state && !state.ok ? <Alert>{state.error}</Alert> : null}
      <div className="sticky bottom-24 md:bottom-4"><SubmitButton pending={pending} size="lg" className="w-full shadow-lg">{t("bookings.rules.f.save")}</SubmitButton></div>
    </form>
  );
}
