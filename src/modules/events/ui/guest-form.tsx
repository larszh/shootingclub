"use client";

import { useActionState } from "react";
import { MailCheck } from "lucide-react";
import { Alert, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { Switch } from "@/components/ui/controls";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { useT } from "@/components/locale";
import type { ActionResult } from "@/lib/action-result";
import { MAX_PUBLIC_PERSONS } from "../public";
import { addClubGuestAction, publicSignUpAction, updateGuestAction } from "../public-actions";

type Defaults = { name: string; phone: string; persons: number; note: string };
const EMPTY: Defaults = { name: "", phone: "", persons: 1, note: "" };

/** Gemeinsame Felder. `email`: Pflicht, freiwillig oder gar nicht (die Adresse ist nachträglich nicht änderbar). */
function Fields({ defaults = EMPTY, email, max, errors }: { defaults?: Defaults; email: "required" | "optional" | "none"; max: number; errors: Record<string, string> }) {
  const t = useT();
  return (
    <>
      <Field label={t("club.guest.f.name")} error={errors.name}>
        <Input name="name" defaultValue={defaults.name} autoComplete={email === "optional" ? "off" : "name"} maxLength={80} required />
      </Field>
      {email === "none" ? null : (
        <Field label={email === "optional" ? t("club.guest.f.emailOptional") : t("club.guest.f.email")} hint={t(email === "optional" ? "club.guest.f.emailHintClub" : "club.guest.f.emailHint")} error={errors.email}>
          <Input name="email" type="email" inputMode="email" autoComplete={email === "optional" ? "off" : "email"} maxLength={191} required={email === "required"} />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("club.guest.f.phone")} error={errors.phone}>
          <Input name="phone" type="tel" defaultValue={defaults.phone} autoComplete={email === "optional" ? "off" : "tel"} maxLength={40} />
        </Field>
        <Field label={t("club.guest.f.persons")} error={errors.persons}>
          <Select name="persons" defaultValue={String(defaults.persons)}>
            {Array.from({ length: Math.max(1, max) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{t(`club.guest.persons.${n === 1 ? "one" : "other"}`, { n })}</option>)}
          </Select>
        </Field>
      </div>
      <Field label={t("club.guest.f.note")} error={errors.note}>
        <Textarea name="note" defaultValue={defaults.note} maxLength={190} className="min-h-20" />
      </Field>
    </>
  );
}

const errorsOf = (s: ActionResult<unknown> | null) => (s && !s.ok ? (s.fieldErrors ?? {}) : {});

/** Anmeldung auf der öffentlichen Seite. */
export function PublicSignUpForm({ token, free }: { token: string; free: number | null }) {
  const t = useT();
  const [state, action, pending] = useActionState(publicSignUpAction.bind(null, token), null);
  const full = free !== null && free < 1;
  if (state?.ok) {
    // Neue Anmeldungen leiten weiter; hier landet, wer sich mit dieser Adresse schon angemeldet hat.
    return (
      <Card className="animate-rise p-5 text-center" role="status">
        <MailCheck className="mx-auto h-8 w-8 text-ok" aria-hidden />
        <h2 className="mt-2 font-semibold">{t("club.guest.existingTitle")}</h2>
        <p className="mt-1 text-sm text-ink-2">{t("club.guest.existingText")}</p>
      </Card>
    );
  }
  return (
    <Card className="animate-rise p-4">
      <form onSubmit={submitKeepingValues(action)} className="space-y-4" noValidate>
        <Fields email="required" max={MAX_PUBLIC_PERSONS} errors={errorsOf(state)} />
        {/* Ausgebucht: nur noch Warteliste. Knapp: freiwillig, sonst kommt die Meldung «nur noch n Plätze». */}
        {full ? <input type="hidden" name="waitlist" value="on" /> : free !== null && free < MAX_PUBLIC_PERSONS ? <Switch name="waitlist" label={t("club.wait.public.option")} /> : null}
        {/* Falle für Formular-Roboter: unsichtbar und nicht erreichbar mit Tastatur oder Vorleseprogramm */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
        </div>
        {state && !state.ok ? <Alert>{state.error}</Alert> : null}
        <SubmitButton size="lg" className="w-full" pending={pending} pendingText={t("club.guest.sending")}>{t(full ? "club.wait.join" : "club.guest.submit")}</SubmitButton>
        <p className="text-xs text-ink-3">{t("club.guest.privacy")}</p>
      </form>
    </Card>
  );
}

/** Eigene Angaben ändern (persönlicher Link). */
export function GuestEditForm({ manageToken, defaults, max }: { manageToken: string; defaults: Defaults; max: number }) {
  const t = useT();
  const [state, action, pending] = useActionState(updateGuestAction.bind(null, manageToken), null);
  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-4" noValidate>
      <Fields defaults={defaults} email="none" max={max} errors={errorsOf(state)} />
      {state ? <Alert tone={state.ok ? "ok" : "error"}>{state.ok ? state.message : state.error}</Alert> : null}
      <SubmitButton className="w-full" pending={pending}>{t("money.common.saveChanges")}</SubmitButton>
    </form>
  );
}

/** Der Verein trägt jemanden ein (Anruf, Mail). Nach Erfolg leeres Formular. */
export function ClubGuestForm({ eventId, limited }: { eventId: string; /** Anzahl Plätze begrenzt */ limited: boolean }) {
  const t = useT();
  const [state, action, pending] = useActionState(addClubGuestAction.bind(null, eventId), null);
  return (
    <form key={state?.ok ? state.message : "form"} onSubmit={submitKeepingValues(action)} className="space-y-4" noValidate>
      <Fields email="optional" max={MAX_PUBLIC_PERSONS} errors={errorsOf(state)} />
      {limited ? <Switch name="waitlist" defaultChecked label={t("club.wait.public.option")} /> : null}
      {state ? <Alert tone={state.ok ? "ok" : "error"}>{state.ok ? state.message : state.error}</Alert> : null}
      <SubmitButton className="w-full" pending={pending}>{t("club.guest.admin.add")}</SubmitButton>
    </form>
  );
}
