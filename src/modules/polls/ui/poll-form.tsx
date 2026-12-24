"use client";

import { useActionState, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { Alert, Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { Segmented, Switch } from "@/components/ui/controls";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { createPollAction, updatePollAction } from "../actions";
import { MAX_OPTIONS, POLL_AUDIENCES, POLL_RESULTS, type PollKind } from "../types";

export type PollFormInitial = {
  id?: string; title: string; description: string; kind: PollKind; results: string; audience: string; closesDate: string; closesTime: string;
  /** bestehende Antworten (nur Anzeige beim Bearbeiten) */
  existing: string[];
};

type Row = { key: number; a: string; b: string };

export function PollForm({ initial }: { initial: PollFormInitial }) {
  const t = useT();
  const edit = !!initial.id;
  const [state, action, pending] = useActionState(edit ? updatePollAction.bind(null, initial.id!) : createPollAction, null);
  const [kind, setKind] = useState<PollKind>(initial.kind);
  const nextKey = useRef(3);
  const [rows, setRows] = useState<Row[]>(edit ? [] : [0, 1, 2].map((key) => ({ key, a: "", b: "" })));
  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  const set = (key: number, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const add = () => setRows((r) => {
    // Neuer Termin: gleiche Uhrzeit wie der letzte, spart Tipparbeit
    const key = nextKey.current++;
    return [...r, { key, a: "", b: kind === "DATE" ? (r[r.length - 1]?.b ?? "") : "" }];
  });
  const changeKind = (k: PollKind) => {
    setKind(k);
    setRows([0, 1, 2].map(() => ({ key: nextKey.current++, a: "", b: "" })));
  };

  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-4" noValidate>
      <Card className="space-y-4 p-4">
        {edit ? null : (
          <Segmented name="kind" label={t("club.poll.f.kind")} value={kind} onChange={changeKind}
            options={[{ value: "CHOICE", label: t("club.poll.kind.CHOICE") }, { value: "DATE", label: t("club.poll.kind.DATE") }]} />
        )}
        <Field label={t("club.poll.f.title")} error={errors.title}>
          <Input name="title" defaultValue={initial.title} maxLength={150} placeholder={t(`club.poll.f.titlePh.${kind}`)} required />
        </Field>
        <Field label={t("club.poll.f.description")} error={errors.description}>
          <Textarea name="description" defaultValue={initial.description} maxLength={2000} className="min-h-20" />
        </Field>
      </Card>

      <Card className="space-y-3 p-4">
        <div>
          <h2 className="font-medium">{t(kind === "DATE" ? "club.poll.f.dates" : "club.poll.f.options")}</h2>
          <p className="text-xs text-ink-3">{t(edit ? "club.poll.f.optionsEdit" : kind === "DATE" ? "club.poll.f.datesHint" : "club.poll.f.optionsHint")}</p>
        </div>
        {initial.existing.length ? <ul className="list-inside list-disc text-sm text-ink-2">{initial.existing.map((l) => <li key={l}>{l}</li>)}</ul> : null}
        {rows.map((r, i) => (
          <div key={r.key} className="flex items-center gap-2">
            {kind === "DATE" ? (
              <>
                <Input name="date" type="date" value={r.a} onChange={(e) => set(r.key, { a: e.target.value })} aria-label={t("club.poll.f.dateAria", { n: i + 1 })} className="min-w-0 flex-[3]" />
                <Input name="time" type="time" value={r.b} onChange={(e) => set(r.key, { b: e.target.value })} aria-label={t("club.poll.f.timeAria", { n: i + 1 })} className="min-w-0 flex-[2]" />
              </>
            ) : (
              <Input name="option" value={r.a} maxLength={120} onChange={(e) => set(r.key, { a: e.target.value })} aria-label={t("club.poll.f.optionAria", { n: i + 1 })} placeholder={t("club.poll.f.optionAria", { n: i + 1 })} />
            )}
            <Button type="button" variant="ghost" className="w-11 shrink-0 px-0" aria-label={t("club.poll.f.removeAria", { n: i + 1 })} onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}><X className="h-4 w-4" aria-hidden /></Button>
          </div>
        ))}
        {errors.options ? <p className="text-sm text-danger" role="alert">{errors.options}</p> : null}
        {rows.length + initial.existing.length < MAX_OPTIONS ? (
          <Button type="button" variant="secondary" onClick={add}><Plus className="h-4 w-4" aria-hidden /> {t(kind === "DATE" ? "club.poll.f.addDate" : "club.poll.f.addOption")}</Button>
        ) : null}
        {!edit && kind === "CHOICE" ? <Switch name="multiple" label={t("club.poll.f.multiple")} /> : null}
      </Card>

      <Card className="space-y-4 p-4">
        <div className="grid grid-cols-[3fr_2fr] gap-3">
          <Field label={t("club.poll.f.closes")} error={errors.closesDate ?? errors.closesTime}>
            <Input name="closesDate" type="date" defaultValue={initial.closesDate} />
          </Field>
          <Field label={t("club.poll.f.closesTime")}>
            <Input name="closesTime" type="time" defaultValue={initial.closesTime} />
          </Field>
        </div>
        <Field label={t("club.poll.f.audience")}>
          <Select name="audience" defaultValue={initial.audience}>{POLL_AUDIENCES.map((a) => <option key={a} value={a}>{t(`club.poll.audience.${a}`)}</option>)}</Select>
        </Field>
        <Field label={t("club.poll.f.results")} hint={t("club.poll.f.resultsHint")}>
          <Select name="results" defaultValue={initial.results}>{POLL_RESULTS.map((r) => <option key={r} value={r}>{t(`club.poll.results.${r}`)}</option>)}</Select>
        </Field>
        {edit ? null : (
          <>
            <Switch name="anonymous" label={t("club.poll.f.anonymous")} description={t("club.poll.f.anonymousHint")} />
            <Switch name="notify" defaultChecked label={t("club.poll.f.notify")} description={t("club.poll.f.notifyHint")} />
          </>
        )}
      </Card>
      {state && !state.ok ? <Alert>{state.error}</Alert> : null}
      <SubmitButton size="lg" className="w-full" pending={pending}>{t(edit ? "money.common.saveChanges" : "club.poll.create")}</SubmitButton>
    </form>
  );
}
