"use client";

import { useActionState, useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { ActionButton } from "@/components/ui/action-button";
import { Segmented } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/dialog";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { useT } from "@/components/locale";
import type { ActionResult } from "@/lib/action-result";
import { deleteItemAction, moveItemAction, saveItemAction } from "../actions";
import { ITEM_KINDS, MAJORITIES, type ItemKind, type Majority } from "../rules";

export type AgendaItem = { id: string; kind: ItemKind; title: string; description: string | null; majority: Majority; hasMinutes: boolean };

export function AgendaEditor({ assemblyId, items, locked }: { assemblyId: string; items: AgendaItem[]; locked: boolean }) {
  const t = useT();
  const [edit, setEdit] = useState<AgendaItem | "new" | null>(null);
  return (
    <>
      {items.length ? (
        <Card className="divide-y divide-line overflow-hidden">
          {items.map((it, i) => (
            <div key={it.id} className="px-4 py-3">
              <div className="flex items-start gap-3">
                <span className="w-6 shrink-0 text-right font-medium tabular-nums text-ink-3">{i + 1}.</span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium">{it.title}</p>
                  {it.description ? <p className="mt-0.5 line-clamp-3 whitespace-pre-line break-words text-sm text-ink-2">{it.description}</p> : null}
                  {it.kind !== "INFO" ? <Badge className="mt-1.5">{t(`club.gv.kind.${it.kind}`)}</Badge> : null}
                </div>
              </div>
              {locked ? null : (
                <div className="mt-1 flex justify-end">
                  <ActionButton variant="ghost" className="w-11 !px-0" disabled={i === 0} aria-label={t("club.gv.up", { title: it.title })} action={() => moveItemAction(assemblyId, it.id, "up")}><ArrowUp className="h-4 w-4" aria-hidden /></ActionButton>
                  <ActionButton variant="ghost" className="w-11 !px-0" disabled={i === items.length - 1} aria-label={t("club.gv.down", { title: it.title })} action={() => moveItemAction(assemblyId, it.id, "down")}><ArrowDown className="h-4 w-4" aria-hidden /></ActionButton>
                  <Button type="button" variant="ghost" className="w-11 !px-0" aria-label={t("club.gv.edit", { title: it.title })} onClick={() => setEdit(it)}><Pencil className="h-4 w-4" aria-hidden /></Button>
                  <ActionButton variant="ghost" className="w-11 !px-0" aria-label={t("club.gv.delete", { title: it.title })} action={() => deleteItemAction(assemblyId, it.id)}
                    confirm={{ title: t("club.gv.deleteAsk", { title: it.title }), message: it.hasMinutes ? t("club.gv.deleteMinutes") : undefined, tone: "danger", confirmLabel: t("club.gv.deleteConfirm") }}><Trash2 className="h-4 w-4 text-danger" aria-hidden /></ActionButton>
                </div>
              )}
            </div>
          ))}
        </Card>
      ) : <Card className="p-4 text-sm text-ink-2">{t("club.gv.noItems")}</Card>}
      {locked ? null : <Button type="button" variant="secondary" className="mt-3" onClick={() => setEdit("new")}><Plus className="h-4 w-4" aria-hidden /> {t("club.gv.add")}</Button>}
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={t(edit === "new" ? "club.gv.add" : "club.gv.editTitle")}>
        {edit ? <ItemForm key={edit === "new" ? "new" : edit.id} assemblyId={assemblyId} item={edit === "new" ? null : edit} onDone={() => setEdit(null)} /> : null}
      </Dialog>
    </>
  );
}

function ItemForm({ assemblyId, item, onDone }: { assemblyId: string; item: AgendaItem | null; onDone: () => void }) {
  const t = useT();
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? "INFO");
  const [state, action, pending] = useActionState(async (prev: ActionResult | null, fd: FormData) => {
    const r = await saveItemAction(assemblyId, item?.id ?? null, prev, fd);
    if (r.ok) onDone();
    return r;
  }, null);
  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-4 pb-3" noValidate>
      <Field label={t("club.gv.f.title")} error={state && !state.ok ? state.fieldErrors?.title : undefined}><Input name="title" defaultValue={item?.title} required maxLength={190} autoComplete="off" data-autofocus /></Field>
      <Segmented value={kind} onChange={setKind} label={t("club.gv.f.kind")} options={ITEM_KINDS.map((k) => ({ value: k, label: t(`club.gv.kind.${k}`) }))} />
      <input type="hidden" name="kind" value={kind} />
      {kind === "INFO" ? <input type="hidden" name="majority" value={item?.majority ?? "PRESENT"} /> : (
        <Field label={t("club.gv.f.majority")} hint={t("club.gv.f.majorityHint")}>
          <Select name="majority" defaultValue={item?.majority ?? "PRESENT"}>{MAJORITIES.map((m) => <option key={m} value={m}>{t(`club.gv.majority.${m}`)}</option>)}</Select>
        </Field>
      )}
      <Field label={t(kind === "VOTE" ? "club.gv.f.motion" : "club.gv.f.description")} hint={t("club.gv.f.descriptionHint")}><Textarea name="description" defaultValue={item?.description ?? ""} maxLength={5000} className="min-h-28" /></Field>
      {state && !state.ok && !state.fieldErrors ? <Alert>{state.error}</Alert> : null}
      <SubmitButton pending={pending} className="w-full sm:w-auto">{t("club.gv.save")}</SubmitButton>
    </form>
  );
}
