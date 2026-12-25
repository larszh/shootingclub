"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { UserPlus } from "lucide-react";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import { Switch } from "@/components/ui/controls";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { MEMBER_STATUSES } from "@/modules/members/types";
import { createMemberAction } from "@/modules/members/create-action";

type Props = { today: string; lastNumber: number | null; categories: Array<{ id: string; label: string }> };

/** Nach dem Speichern leert sich das Formular, damit sich eine Liste am Stück abtippen lässt. */
export function NewMemberForm(props: Props) {
  const t = useT();
  const [state, action, pending] = useActionState(createMemberAction, null);
  const data = state?.ok ? state.data : undefined;
  const done = data && data.kind !== "similar";
  // Neuer Schlüssel pro erfasster Person (leeres Formular), sonst bleiben die Eingaben stehen
  const [round, setRound] = useState(0);
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (done) setRound(round + 1);
  }
  return (
    <>
      {data?.kind === "created" ? (
        <Alert tone="ok" className="mb-4">
          {state?.ok ? state.message : null}{" "}
          <Link href={`/admin/members/${data.membershipId}`} className="font-medium underline underline-offset-2">{t("club.newmem.open")}</Link>
        </Alert>
      ) : data?.kind === "invited" ? (
        <Alert tone="info" className="mb-4">{t(data.mailed ? "club.newmem.invited" : "club.newmem.invitedNoMail")}</Alert>
      ) : null}
      <Fields key={round} {...props} errors={state && !state.ok ? (state.fieldErrors ?? {}) : {}} pending={pending} submit={action} autoFocus={round > 0}>
        {state && !state.ok ? <Alert>{state.error}</Alert> : null}
        {data?.kind === "similar" ? (
          <Alert tone="warn" title={t(`club.newmem.similar.${data.similar.reason === "nameBirth" ? "name" : data.similar.reason}`, { name: data.similar.name })}>
            <Link href={`/admin/members/${data.similar.membershipId}`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-2">{t("club.newmem.similar.open", { name: data.similar.name })}</Link>
            {data.similar.reason !== "email" ? (
              <div><Button type="button" variant="secondary" disabled={pending} onClick={(e) => {
                // Kein Absende-Knopf: Die Eingabetaste würde sonst ungefragt «trotzdem erfassen» auslösen.
                const fd = new FormData(e.currentTarget.form!);
                fd.set("force", "1");
                startTransition(() => action(fd));
              }}>{t("club.newmem.similar.force")}</Button></div>
            ) : null}
          </Alert>
        ) : null}
      </Fields>
    </>
  );
}

function Fields({ today, lastNumber, categories, errors, pending, submit, autoFocus, children }: Props & { errors: Record<string, string>; pending: boolean; submit: (fd: FormData) => void; autoFocus: boolean; children: React.ReactNode }) {
  const t = useT();
  const [email, setEmail] = useState("");
  return (
    <Card className="animate-rise p-4">
      <form onSubmit={submitKeepingValues(submit)} className="space-y-5" noValidate>
        <div className="space-y-3">
          <Field label={t("adm1.common.name")} error={errors.name}><Input name="name" required maxLength={191} autoComplete="off" autoFocus={autoFocus} placeholder={t("adm1.inv.namePlaceholder")} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("adm1.common.email")} hint={t("club.newmem.emailHint")} error={errors.email}><Input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={191} autoComplete="off" /></Field>
            <Field label={t("adm1.member.phone")} error={errors.phone}><Input name="phone" type="tel" inputMode="tel" maxLength={40} autoComplete="off" /></Field>
          </div>
          {email.trim() ? <Switch name="sendMail" defaultChecked label={t("club.newmem.sendMail")} description={t("club.newmem.sendMailHint")} /> : null}
          <Field label={t("adm1.member.street")} error={errors.street}><Input name="street" maxLength={80} autoComplete="off" /></Field>
          <div className="grid grid-cols-[110px_1fr] gap-3">
            <Field label={t("adm1.member.zip")} error={errors.zip}><Input name="zip" inputMode="numeric" maxLength={12} autoComplete="off" /></Field>
            <Field label={t("adm1.tenant.city")} error={errors.city}><Input name="city" maxLength={80} autoComplete="off" /></Field>
          </div>
          <Field label={t("adm1.member.birthDate")} error={errors.birthDate}><Input name="birthDate" type="date" max={today} min="1900-01-01" /></Field>
        </div>
        <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
          <Field label={t("adm1.common.status")} error={errors.status}>
            <Select name="status" defaultValue="ACTIVE">
              {MEMBER_STATUSES.filter((s) => s !== "LEFT").map((s) => <option key={s} value={s}>{t(`members.status.${s}`)}</option>)}
            </Select>
          </Field>
          <Field label={t("adm1.members.feeCategory")} error={errors.feeCategoryId}>
            <Select name="feeCategoryId" defaultValue="">
              <option value="">{t("adm1.member.none")}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </Select>
          </Field>
          <Field label={t("adm1.members.sort.number")} hint={lastNumber !== null ? t("club.newmem.lastNumber", { nr: lastNumber }) : undefined} error={errors.memberNumber}><Input name="memberNumber" maxLength={40} autoComplete="off" /></Field>
          <Field label={t("adm1.member.joined")} error={errors.joinedAt}><Input name="joinedAt" type="date" defaultValue={today} /></Field>
        </div>
        {children}
        <SubmitButton pending={pending} pendingText={t("adm1.common.saving")} className="w-full sm:w-auto"><UserPlus className="h-4 w-4" aria-hidden /> {t("club.newmem.submit")}</SubmitButton>
      </form>
    </Card>
  );
}
