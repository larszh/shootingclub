"use client";

import { useActionState, useState } from "react";
import { Alert, Card, Field, Textarea } from "@/components/ui";
import { Switch } from "@/components/ui/controls";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { saveGuestBookingAction } from "../public-actions";
import { resourceKindLabelT } from "../i18n";

type Props = {
  settings: { guestEnabled: boolean; guestApproval: boolean; guestOnline: boolean; guestOnsite: boolean; guestInfo: string | null; approvalRequired: boolean };
  resources: Array<{ id: string; name: string; kind: string; isActive: boolean; guestBookable: boolean }>;
  /** Name des eingerichteten Zahlungsanbieters, sonst null */
  provider: string | null;
};

/** Verwaltung «Ohne Konto»: einschalten, Anlagen wählen, Freigabe und Bezahlung. */
export function GuestSettingsForm({ settings: s, resources, provider }: Props) {
  const t = useT();
  const [state, action, pending] = useActionState(saveGuestBookingAction, null);
  const [approval, setApproval] = useState(s.guestApproval);
  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-5">
      <Card className="animate-rise space-y-4 p-4">
        <Switch name="guestEnabled" defaultChecked={s.guestEnabled} label={t("club.gbook.admin.enable")} description={t("club.gbook.admin.enableHint")} />
        <fieldset>
          <legend className="text-sm font-medium">{t("club.gbook.admin.resources")}</legend>
          <p className="text-xs text-ink-3">{t("club.gbook.admin.resourcesHint")}</p>
          <div className="mt-2 divide-y divide-line rounded-control border border-line">
            {resources.map((r) => (
              <label key={r.id} className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2">
                <input type="checkbox" name="resource" value={r.id} defaultChecked={r.guestBookable} className="h-5 w-5 accent-[var(--ink)]" />
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{r.name}</span><span className="block text-xs text-ink-3">{resourceKindLabelT(r.kind, t)}{r.isActive ? "" : ` · ${t("club.gbook.admin.inactive")}`}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      </Card>

      <Card className="animate-rise space-y-4 p-4">
        <h3 className="font-semibold">{t("club.gbook.admin.rules")}</h3>
        {s.approvalRequired ? (
          <>
            <p className="text-sm text-ink-2">{t("club.gbook.admin.approvalAlways")}</p>
            {approval ? <input type="hidden" name="guestApproval" value="on" /> : null}
          </>
        ) : <Switch name="guestApproval" checked={approval} onChange={setApproval} label={t("club.gbook.admin.approval")} description={t(approval ? "club.gbook.admin.approvalOn" : "club.gbook.admin.approvalOff")} />}
        <Switch name="guestOnline" defaultChecked={s.guestOnline} label={t("club.gbook.admin.online")} description={provider ? t("club.gbook.admin.onlineVia", { provider }) : t("club.gbook.admin.onlineNone")} />
        <Switch name="guestOnsite" defaultChecked={s.guestOnsite} label={t("club.gbook.admin.onsite")} description={t("club.gbook.admin.onsiteHint")} />
        <p className="text-xs text-ink-3">{t("club.gbook.admin.priceHint")}</p>
        <Field label={t("club.gbook.admin.info")} hint={t("club.gbook.admin.infoHint")}>
          <Textarea name="guestInfo" defaultValue={s.guestInfo ?? ""} maxLength={1000} className="min-h-24" placeholder={t("club.gbook.admin.infoPh")} />
        </Field>
      </Card>

      {state ? <Alert tone={state.ok ? "ok" : "error"}>{state.ok ? state.message : state.error}</Alert> : null}
      <SubmitButton pending={pending} size="lg" className="w-full">{t("money.common.saveChanges")}</SubmitButton>
    </form>
  );
}
