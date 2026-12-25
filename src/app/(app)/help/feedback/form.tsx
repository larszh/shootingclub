"use client";

import { useActionState, useState } from "react";
import { Send } from "lucide-react";
import { Alert, Card, Field, Textarea } from "@/components/ui";
import { Segmented } from "@/components/ui/controls";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { sendFeedbackAction } from "@/modules/feedback/actions";
import { FEEDBACK_KINDS, FEEDBACK_MAX, type FeedbackKind } from "@/modules/feedback/types";

export function FeedbackForm({ from, code }: { from: string; code: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(sendFeedbackAction, null);
  const [kind, setKind] = useState<FeedbackKind>("PROBLEM");
  const [round, setRound] = useState(0);
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state?.ok) setRound(round + 1);
  }
  return (
    <Card className="animate-rise p-4">
      <form key={round} onSubmit={submitKeepingValues(action)} className="space-y-4" noValidate>
        {state?.ok ? <Alert tone="ok">{state.message}</Alert> : null}
        <Segmented value={kind} onChange={setKind} label={t("club.feedback.kindLabel")} options={FEEDBACK_KINDS.map((k) => ({ value: k, label: t(`club.feedback.kind.${k}`) }))} />
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="from" value={from} />
        <input type="hidden" name="code" value={code} />
        <Field label={t(`club.feedback.ask.${kind}`)} error={state && !state.ok ? state.fieldErrors?.message : undefined}>
          <Textarea name="message" required maxLength={FEEDBACK_MAX} className="min-h-32" placeholder={t(`club.feedback.ph.${kind}`)} />
        </Field>
        {code ? <p className="text-xs text-ink-3">{t("shell.error.code")} <span className="font-mono">{code}</span></p> : null}
        {state && !state.ok && !state.fieldErrors ? <Alert>{state.error}</Alert> : null}
        <SubmitButton pending={pending} className="w-full sm:w-auto"><Send className="h-4 w-4" aria-hidden /> {t("club.feedback.send")}</SubmitButton>
        <p className="text-xs text-ink-3">{t("club.feedback.sentAlong")}</p>
      </form>
    </Card>
  );
}
