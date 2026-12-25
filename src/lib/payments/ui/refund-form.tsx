"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Undo2 } from "lucide-react";
import { Alert, Card, Field, Input } from "@/components/ui";
import { ActionButton } from "@/components/ui/action-button";
import { SubmitButton } from "@/components/ui/form";
import { useLocale, useT } from "@/components/locale";
import { formatMoneyLocale } from "@/lib/i18n/core";
import { confirmDialog, isNetworkError, toast } from "@/lib/ui-feedback";
import { parseMoneyToCents } from "@/lib/money";
import type { ActionResult } from "@/lib/action-result";
import { refundPaymentAction, resolveRefundAction } from "../refund-actions";

/** Betrag zurückerstatten: vorausgefüllt mit dem ganzen Rest. */
export function RefundForm({ paymentId, maxCents, currency, provider }: { paymentId: string; maxCents: number; currency: string; provider: string }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [state, setState] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const [amount, setAmount] = useState((maxCents / 100).toFixed(2));
  // Nach einer Teilerstattung den neuen Rest vorschlagen
  const [seen, setSeen] = useState(maxCents);
  if (seen !== maxCents) {
    setSeen(maxCents);
    setAmount((maxCents / 100).toFixed(2));
  }
  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {};

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const cents = parseMoneyToCents(amount);
    if (!(cents > 0 && cents <= maxCents)) {
      const text = t("club.refund.err.amount", { max: formatMoneyLocale(maxCents, locale, currency) });
      setState({ ok: false, error: text, fieldErrors: { amount: text } });
      return;
    }
    setState(null);
    if (!(await confirmDialog({ title: t("club.refund.ask", { amount: formatMoneyLocale(cents, locale, currency) }), message: t("club.refund.askText"), tone: "danger", confirmLabel: t("club.refund.send") }))) return;
    start(async () => {
      try {
        const res = await refundPaymentAction(paymentId, fd);
        setState(res);
        // Als Meldung, weil das Formular nach der vollen Rückerstattung verschwindet
        if (res.ok && res.message) toast.success(res.message);
      } catch (err) {
        // Verbindung weg: Der Auftrag kann trotzdem angekommen sein, der Verlauf unten zeigt es
        setState({ ok: false, error: t(isNetworkError(err) ? "shell.ui.offlineRetry" : "shell.ui.failedRetry") });
      }
      router.refresh();
    });
  }

  return (
    <Card className="animate-rise p-4">
      <p className="text-sm text-ink-2">{t("club.refund.lead", { provider })}</p>
      <form
        className="mt-4 space-y-4"
        noValidate
        onSubmit={submit}
      >
        <Field label={t("club.refund.field", { currency })} hint={t("club.refund.max", { amount: formatMoneyLocale(maxCents, locale, currency) })} error={errors.amount}>
          <Input name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} maxLength={20} autoComplete="off" required />
        </Field>
        <Field label={t("club.refund.reason")}>
          <Input name="reason" maxLength={190} autoComplete="off" />
        </Field>
        {state && !state.ok && !errors.amount ? <Alert>{state.error}</Alert> : null}
        <SubmitButton className="w-full" pending={pending} pendingText={t("club.refund.sending")}><Undo2 className="h-4 w-4" aria-hidden /> {t("club.refund.send")}</SubmitButton>
        <p className="text-xs text-ink-3">{t("club.refund.keeps")}</p>
      </form>
    </Card>
  );
}

/** Unklare Rückerstattung klären. */
export function ResolveRefund({ refundId }: { refundId: string }) {
  const t = useT();
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <ActionButton action={() => resolveRefundAction(refundId, true)} refresh>{t("club.refund.itWorked")}</ActionButton>
      <ActionButton variant="secondary" action={() => resolveRefundAction(refundId, false)} refresh>{t("club.refund.itFailed")}</ActionButton>
    </div>
  );
}
