"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveFeeRulesAction } from "@/modules/billing/actions";
import type { FeeRules } from "@/modules/billing/fee-rules";
import { Alert, Card, Field, Input, Select } from "@/components/ui";
import { Switch } from "@/components/ui/controls";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { useT } from "@/components/locale";

/** Beitragsregeln des Vereins: Familienrabatt, Höchstbetrag und anteilige Beiträge. */
export function FeeRulesForm({ rules, currency }: { rules: FeeRules; currency: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(saveFeeRulesAction, null);
  const [join, setJoin] = useState(rules.proRataJoin);
  const [leave, setLeave] = useState(rules.proRataLeave);
  return (
    <Card className="animate-rise p-4">
      <form onSubmit={submitKeepingValues(action)} className="space-y-4">
        <p className="text-sm text-ink-3">{t("club.fee.rulesHint")}</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("club.fee.percent")} hint={t("club.fee.percentHint")}><Input name="familyDiscountPercent" type="number" inputMode="numeric" min={0} max={100} defaultValue={rules.familyDiscountPercent} /></Field>
          <Field label={t("club.fee.from")}>
            <Select name="familyDiscountFrom" defaultValue={String(rules.familyDiscountFrom)}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 1 ? t("club.fee.from.1") : n}</option>)}
            </Select>
          </Field>
        </div>
        <Field label={t("club.fee.max", { currency })} hint={t("club.fee.maxHint")}><Input name="familyMax" inputMode="decimal" defaultValue={rules.familyMaxCents === null ? "" : (rules.familyMaxCents / 100).toFixed(2)} /></Field>
        <div className="text-xs text-ink-3">
          <p>{t("club.fee.familyHint")}</p>
          <Link href="/admin/members/households" className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-2">{t("club.fee.households")}</Link>
        </div>
        <div className="space-y-3 border-t border-line pt-4">
          <Switch name="proRataJoin" checked={join} onChange={setJoin} label={t("club.fee.join")} description={t("club.fee.joinHint")} />
          <Switch name="proRataLeave" checked={leave} onChange={setLeave} label={t("club.fee.leave")} description={t("club.fee.leaveHint")} />
        </div>
        {state && !state.ok ? <Alert>{state.error}</Alert> : state?.ok && state.message ? <Alert tone="ok">{state.message}</Alert> : null}
        <SubmitButton size="sm" pending={pending}>{t("adm1.common.save")}</SubmitButton>
      </form>
    </Card>
  );
}
