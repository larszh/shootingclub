"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Alert, Card, Field, Input, Select } from "@/components/ui";
import { ActionButton } from "@/components/ui/action-button";
import { SubmitButton } from "@/components/ui/form";
import { useLocale, useT } from "@/components/locale";
import { formatMoneyLocale } from "@/lib/i18n/core";
import type { ActionResult } from "@/lib/action-result";
import { isNetworkError, toast } from "@/lib/ui-feedback";
import { addPartPaymentAction, removePartPaymentAction } from "../part-actions";
import { PART_METHODS } from "../part-types";

export function PartPaymentForm({ invoiceId, openCents, currency, today }: { invoiceId: string; openCents: number; currency: string; today: string }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [state, setState] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      try {
        const res = await addPartPaymentAction(invoiceId, fd);
        setState(res);
        // Als Meldung: Das Formular wird mit dem neuen Rest neu aufgebaut
        if (res.ok && res.message) toast.success(res.message);
      } catch (err) {
        setState({ ok: false, error: t(isNetworkError(err) ? "shell.ui.offlineRetry" : "shell.ui.failedRetry") });
      }
      router.refresh();
    });
  };
  return (
    <Card className="animate-rise p-4">
      <p className="text-sm text-ink-2">{t("club.part.lead")}</p>
      <form className="mt-4 space-y-4" noValidate onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("club.part.amount")} hint={`${t("club.part.open")}: ${formatMoneyLocale(openCents, locale, currency)}`} error={errors.amount}>
            <Input name="amount" inputMode="decimal" maxLength={15} autoComplete="off" required />
          </Field>
          <Field label={t("club.part.date")} error={errors.date}>
            <Input name="date" type="date" defaultValue={today} max={today} required />
          </Field>
          <Field label={t("club.part.method")} error={errors.method}>
            <Select name="method" defaultValue="BANK">{PART_METHODS.map((m) => <option key={m} value={m}>{t(`club.part.method.${m}`)}</option>)}</Select>
          </Field>
        </div>
        <Field label={t("club.part.note")} error={errors.note}><Input name="note" maxLength={150} autoComplete="off" /></Field>
        {state && !state.ok && !Object.keys(errors).length ? <Alert>{state.error}</Alert> : null}
        <SubmitButton className="w-full" pending={pending}>{t("club.part.save")}</SubmitButton>
      </form>
    </Card>
  );
}

export function RemovePartButton({ partId, amount }: { partId: string; amount: string }) {
  const t = useT();
  return (
    <ActionButton variant="ghost" action={() => removePartPaymentAction(partId)} refresh confirm={{ title: t("club.part.removeAsk", { amount }), message: t("club.part.removeText"), tone: "danger", confirmLabel: t("club.part.remove") }} aria-label={t("club.part.remove")}>
      <Trash2 className="h-4 w-4" aria-hidden />
    </ActionButton>
  );
}
