"use client";

import { useActionState, useState } from "react";
import { Alert, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { Segmented, Switch } from "@/components/ui/controls";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { saveContestAction } from "../actions";
import type { ContestKind } from "../types";

export type ContestFormInitial = {
  id: string | null; name: string; kind: ContestKind; programId: string; startsOn: string; endsOn: string; pick: string; officialOnly: boolean; countBest: number | null; thirdPlace: boolean; rulesText: string;
  /** Cup ist ausgelost: Daten werden pro Runde geändert */
  datesLocked: boolean;
};

export function ContestForm({ initial, programs }: { initial: ContestFormInitial; programs: Array<{ id: string; name: string }> }) {
  const t = useT();
  const [state, action, pending] = useActionState(saveContestAction.bind(null, initial.id), null);
  const [kind, setKind] = useState<ContestKind>(initial.kind);
  const err = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-4" noValidate>
      <Card className="space-y-4 p-4">
        {initial.id ? <input type="hidden" name="kind" value={kind} /> : (
          <div>
            <Segmented name="kind" label={t("club.contest.f.kind")} value={kind} onChange={setKind} options={[{ value: "TEAM", label: t("club.contest.kind.TEAM") }, { value: "CUP", label: t("club.contest.kind.CUP") }]} />
            <p className="mt-2 text-xs text-ink-3">{t(`club.contest.kindText.${kind}`)}</p>
          </div>
        )}
        <Field label={t("club.contest.f.name")} error={err.name}><Input name="name" defaultValue={initial.name} maxLength={120} placeholder={t(`club.contest.f.namePh.${kind}`)} required /></Field>
        <Field label={t("club.contest.f.program")} error={err.programId}>
          <Select name="programId" defaultValue={initial.programId}>
            <option value="" disabled>{t("club.contest.f.programPh")}</option>
            {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        {initial.datesLocked ? (
          <>
            <input type="hidden" name="startsOn" value={initial.startsOn} />
            <input type="hidden" name="endsOn" value={initial.endsOn} />
            <p className="text-sm text-ink-3">{t("club.contest.f.datesLocked")}</p>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("club.contest.f.from")} error={err.startsOn}><Input name="startsOn" type="date" defaultValue={initial.startsOn} required /></Field>
            <Field label={t("club.contest.f.to")} error={err.endsOn}><Input name="endsOn" type="date" defaultValue={initial.endsOn} required /></Field>
          </div>
        )}
      </Card>
      <Card className="space-y-4 p-4">
        <Field label={t("club.contest.f.pick")} hint={t(`club.contest.f.pickHint.${kind}`)}>
          <Select name="pick" defaultValue={initial.pick}>
            <option value="BEST">{t("club.contest.pick.BEST")}</option>
            <option value="FIRST">{t("club.contest.pick.FIRST")}</option>
          </Select>
        </Field>
        {kind === "TEAM" ? (
          <Field label={t("club.contest.f.countBest")} hint={t("club.contest.f.countBestHint")} error={err.countBest}><Input name="countBest" type="number" inputMode="numeric" min={1} max={20} defaultValue={initial.countBest ?? ""} /></Field>
        ) : <Switch name="thirdPlace" defaultChecked={initial.thirdPlace} label={t("club.contest.f.third")} description={t("club.contest.f.thirdHint")} />}
        <Switch name="officialOnly" defaultChecked={initial.officialOnly} label={t("club.contest.f.official")} description={t("club.contest.f.officialHint")} />
        <Field label={t("club.contest.f.rules")} error={err.rulesText}><Textarea name="rulesText" defaultValue={initial.rulesText} maxLength={5000} className="min-h-24" /></Field>
      </Card>
      {state && !state.ok ? <Alert>{state.error}</Alert> : null}
      <SubmitButton size="lg" className="w-full" pending={pending}>{t(initial.id ? "money.common.saveChanges" : "club.contest.next")}</SubmitButton>
    </form>
  );
}
