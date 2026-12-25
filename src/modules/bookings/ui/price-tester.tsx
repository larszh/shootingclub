"use client";

import { useState, useTransition } from "react";
import { Calculator } from "lucide-react";
import { testPriceAction, type PriceTestResult } from "@/modules/bookings/price-rule-actions";
import { RULE_STATUSES } from "@/modules/bookings/price-rules";
import { maxPersonsFor } from "@/modules/bookings/pricing";
import { discountReasonLabel, personsText } from "@/modules/bookings/i18n";
import { formatDuration, type DurationOption } from "@/modules/bookings/types";
import { useLocale, useT } from "@/components/locale";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import { Spinner } from "@/components/ui/form";
import { formatMoney } from "@/lib/money";
import { PersonsStepper } from "./persons-stepper";

type ResourceDto = { id: string; name: string; capacity: number; maxPersons: number | null; durationOptions: DurationOption[] | null };
type Settings = { durationOptions: DurationOption[]; maxPersons: number; flatExclusive: boolean; capacityPerPerson: boolean };

/** «Preis testen»: gleiche Berechnung wie beim Buchen, ohne etwas anzulegen. */
export function PriceTester({ resources, partners, settings, today }: { resources: ResourceDto[]; partners: Array<{ id: string; name: string }>; settings: Settings; today: string }) {
  const t = useT();
  const locale = useLocale();
  const optionsFor = (id: string) => resources.find((r) => r.id === id)?.durationOptions ?? settings.durationOptions;
  const [who, setWho] = useState("ACTIVE");
  const [resourceId, setResourceId] = useState(resources[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("18:00");
  const [duration, setDuration] = useState(optionsFor(resources[0]?.id ?? "")[0]?.minutes ?? 60);
  const [persons, setPersons] = useState(1);
  const [result, setResult] = useState<PriceTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const resource = resources.find((r) => r.id === resourceId);
  const max = resource ? maxPersonsFor(resource, settings) : 1;

  /** Jede Änderung macht das Resultat ungültig. */
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setResult(null); setError(null); };
  const pickResource = change((id: string) => {
    setResourceId(id);
    const opts = optionsFor(id);
    if (!opts.some((o) => o.minutes === duration)) setDuration(opts[0]?.minutes ?? 60);
    const r = resources.find((x) => x.id === id);
    if (r) setPersons((n) => Math.min(n, maxPersonsFor(r, settings)));
  });

  const run = () => start(async () => {
    try {
      const r = await testPriceAction({ who, resourceId, date, time, durationMinutes: duration, persons });
      setResult(r.ok ? r.data ?? null : null);
      setError(r.ok ? null : r.error);
    } catch {
      setResult(null);
      setError(t("bookings.common.failed"));
    }
  });

  const q = result?.quote;
  const money = (cents: number) => (cents ? formatMoney(cents, result!.currency) : t("bookings.free"));
  return (
    <Card className="animate-rise p-4">
      <form onSubmit={(e) => { e.preventDefault(); if (!pending) run(); }} className="space-y-4">
        <p className="text-sm text-ink-3">{t("bookings.rules.test.text")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("bookings.rules.test.who")}>
            <Select name="who" value={who} onChange={(e) => change(setWho)(e.target.value)}>
              <optgroup label={t("bookings.rules.test.members")}>
                {RULE_STATUSES.map((s) => <option key={s} value={s}>{t(`bookings.rules.who.${s}`)}</option>)}
              </optgroup>
              {partners.length ? (
                <optgroup label={t("bookings.rules.test.partners")}>
                  {partners.map((p) => <option key={p.id} value={`partner:${p.id}`}>{p.name}</option>)}
                </optgroup>
              ) : null}
              <option value="GUESTS">{t("bookings.rules.who.GUESTS")}</option>
            </Select>
          </Field>
          <Field label={t("bookings.rules.test.resource")}>
            <Select name="resourceId" value={resourceId} onChange={(e) => pickResource(e.target.value)}>
              {resources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label={t("bookings.rules.test.date")} className="col-span-2 sm:col-span-1"><Input name="date" type="date" value={date} onChange={(e) => change(setDate)(e.target.value)} required /></Field>
          <Field label={t("bookings.rules.test.time")}><Input name="time" type="time" step={300} value={time} onChange={(e) => change(setTime)(e.target.value)} required /></Field>
          <Field label={t("bookings.rules.test.duration")}>
            <Select name="duration" value={duration} onChange={(e) => change(setDuration)(Number(e.target.value))}>
              {optionsFor(resourceId).map((o) => <option key={o.minutes} value={o.minutes}>{formatDuration(o.minutes, t)}</option>)}
            </Select>
          </Field>
        </div>
        {max > 1 ? <PersonsStepper value={persons} max={max} onChange={change(setPersons)} locale={locale} /> : null}
        <Button type="submit" variant="secondary" className="w-full" disabled={pending} aria-busy={pending || undefined}>{pending ? <Spinner /> : <Calculator className="h-4 w-4" />} {t("bookings.rules.test.submit")}</Button>
      </form>

      <div aria-live="polite">
        {error ? <div className="mt-4"><Alert>{error}</Alert></div> : null}
        {q ? (
          <dl className="mt-4 divide-y divide-line rounded-control bg-surface-2 px-3.5 text-sm">
            <Line k={t("bookings.rules.test.rule")} v={q.priceRuleLabel ?? t("bookings.rules.test.noRule")} />
            <Line k={q.persons > 1 ? `${t("bookings.rules.test.base")} (${personsText(q.persons, t)})` : t("bookings.rules.test.base")} v={money(q.listPriceCents)} hint={q.detail} />
            {q.priceRuleLabel ? <Line k={t("bookings.rules.test.afterRule")} v={money(q.basePriceCents)} /> : null}
            {q.discountCents > 0 ? <Line k={discountReasonLabel(q.discountReason, t) ?? t("bookings.rules.test.discount")} v={`−${formatMoney(q.discountCents, result!.currency)}`} /> : null}
            <Line k={t("bookings.rules.test.total")} v={money(q.totalCents)} strong />
          </dl>
        ) : null}
      </div>
    </Card>
  );
}

function Line({ k, v, hint, strong }: { k: string; v: string; hint?: string | null; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className={strong ? "font-semibold" : "text-ink-3"}>{k}</dt>
      <dd className={strong ? "text-lg font-semibold leading-5 tabular-nums" : "text-right font-medium tabular-nums"}>{v}{hint ? <span className="block text-xs font-normal text-ink-3">{hint}</span> : null}</dd>
    </div>
  );
}
