"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Alert, Button, Field, Textarea } from "@/components/ui";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { toast } from "@/lib/ui-feedback";
import { saveAwardLimitsAction } from "@/modules/federal/actions";
import { localizeAwardMessage } from "@/modules/federal/awards";
import { useT } from "@/components/locale";

type Props = {
  programId: string;
  year: number;
  /** Gespeicherte Limiten als Text (leer = noch keine) */
  text: string;
  /** Vorschlag, wenn noch nichts gespeichert ist: Vorjahr oder Beispiel */
  suggestion: { text: string; label: string } | null;
  max: number | null;
};

/** Limitentabelle eines Feldschiessen-Programms bearbeiten (Freitext, eine Zeile pro Limite). */
export function AwardLimitsForm({ programId, year, text, suggestion, max }: Props) {
  const router = useRouter();
  const t = useT();
  const [state, action, pending] = useActionState(saveAwardLimitsAction, null);
  // Vorschlag einfügen: Textfeld mit neuem Startwert neu aufbauen (Feld bleibt unkontrolliert).
  const [draft, setDraft] = useState({ value: text, key: 0 });
  const rawErr = state && !state.ok ? state.fieldErrors?.text : undefined;
  const err = rawErr ? localizeAwardMessage(t, rawErr) : undefined;

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.message ? localizeAwardMessage(t, state.message) : t("exchange.awardForm.saved"));
    router.refresh();
  }, [state, router, t]);

  function applySuggestion() {
    if (suggestion) setDraft((d) => ({ value: suggestion.text, key: d.key + 1 }));
  }

  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-3">
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="year" value={year} />
      <Field label={t("exchange.awardForm.label", { year })} hint={`${t("exchange.awardForm.format")}${max ? ` ${t("exchange.awardForm.max", { max })}` : ""}`} error={err}>
        <Textarea
          key={draft.key}
          autoFocus={draft.key > 0}
          name="text"
          defaultValue={draft.value}
          rows={Math.min(14, Math.max(5, draft.value.split("\n").length + 1))}
          maxLength={20_000}
          spellCheck={false}
          className="font-mono text-sm"
          placeholder={`${t("exchange.awardForm.placeholder1")}\n${t("exchange.awardForm.placeholder2")}`}
        />
      </Field>
      <p className="text-xs text-ink-3">{t("exchange.awardForm.note")}</p>
      {state && !state.ok ? <Alert>{localizeAwardMessage(t, state.error)}</Alert> : null}
      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={pending} className="h-11" pendingText={t("exchange.awardForm.saving")}><Save className="h-4 w-4" aria-hidden /> {t("exchange.awardForm.save")}</SubmitButton>
        {suggestion && !text ? (
          <Button type="button" variant="secondary" onClick={applySuggestion} className="h-11">{suggestion.label}</Button>
        ) : null}
      </div>
    </form>
  );
}
