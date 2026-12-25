"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Fingerprint } from "lucide-react";
import { startRegistration } from "@simplewebauthn/browser";
import { finishPasskeyAction, removePasskeyAction, startPasskeyAction } from "@/modules/core/passkey-actions";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { PasswordInput } from "@/components/ui/controls";
import { Spinner } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { isPasskeyAbort, isPasskeyDuplicate, usePasskeySupport } from "@/components/passkey-support";
import { confirmDialog, isNavigationError, isNetworkError, toast } from "@/lib/ui-feedback";

export type PasskeyRow = { id: string; device: string | null; info: string };

export function PasskeyCard({ passkeys, twoFactor, email }: { passkeys: PasskeyRow[]; twoFactor: boolean; email: string }) {
  const t = useT();
  const supported = usePasskeySupport();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const message = (e: unknown) => {
    if (isNavigationError(e)) throw e;
    return t(isPasskeyDuplicate(e) ? "club.passkey.exists" : isPasskeyAbort(e) ? "club.passkey.cancelled" : isNetworkError(e) ? "bookings.common.offline" : "club.passkey.err.save");
  };
  const close = () => { setOpen(false); setPassword(""); setCode(""); setError(null); setFields({}); };

  const add = () => start(async () => {
    setError(null);
    setFields({});
    try {
      const options = await startPasskeyAction(password, code);
      if (!options.ok) {
        setFields(options.fieldErrors ?? {});
        if (!options.fieldErrors) setError(options.error);
        return;
      }
      const res = await finishPasskeyAction(await startRegistration({ optionsJSON: options.data! }));
      if (!res.ok) return setError(res.error);
      toast.success(res.message ?? t("club.passkey.added"));
      close();
    } catch (e) {
      setError(message(e));
    }
  });

  const remove = async (id: string) => {
    if (!(await confirmDialog({ title: t("club.passkey.removeAsk"), message: t("club.passkey.removeText"), confirmLabel: t("club.passkey.remove"), tone: "danger" }))) return;
    start(async () => {
      try {
        const res = await removePasskeyAction(id);
        if (res.ok) toast.success(res.message ?? t("club.passkey.removed"));
        else toast.error(res.error);
      } catch (e) {
        toast.error(message(e));
      }
    });
  };

  return (
    <Card className="animate-rise divide-y divide-line overflow-hidden">
      {passkeys.map((p) => (
        <div key={p.id} className="flex items-center gap-3 px-4 py-3">
          <Fingerprint className="h-5 w-5 shrink-0 text-ink-2" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{p.device ?? t("club.passkey.device")}</p>
            <p className="text-xs text-ink-3">{p.info}</p>
          </div>
          <Button type="button" variant="secondary" size="sm" className="h-11" disabled={pending} aria-label={`${t("club.passkey.remove")}: ${p.device ?? t("club.passkey.device")}`} onClick={() => void remove(p.id)}>{t("club.passkey.remove")}</Button>
        </div>
      ))}
      <div className="space-y-3 p-4">
        <p className="text-sm text-ink-2">{t("club.passkey.intro")}{twoFactor ? ` ${t("club.passkey.introTwofa")}` : ""}</p>
        {supported === false ? <Alert tone="info">{t("club.passkey.unsupported")}</Alert> : open ? (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
            <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
            <Field label={t("club.passkey.password")} error={fields.password}>
              <PasswordInput name="password" autoComplete="current-password" required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!fields.password || undefined} />
            </Field>
            {twoFactor ? (
              <Field label={t("club.passkey.code")} error={fields.code}>
                <Input name="code" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" aria-invalid={!!fields.code || undefined} />
              </Field>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={pending}>{pending ? <Spinner /> : null} {t(pending ? "club.passkey.waiting" : "club.passkey.continue")}</Button>
              <Button type="button" variant="ghost" disabled={pending} onClick={close}>{t("shell.common.cancel")}</Button>
            </div>
          </form>
        ) : (
          <Button type="button" variant={passkeys.length ? "secondary" : "primary"} disabled={!supported} aria-label={`${t("club.passkey.title")}: ${t(passkeys.length ? "club.passkey.more" : "club.passkey.setup")}`} onClick={() => setOpen(true)}>{t(passkeys.length ? "club.passkey.more" : "club.passkey.setup")}</Button>
        )}
        {error ? <Alert icon={<AlertCircle className="h-4 w-4" />}>{error}</Alert> : null}
      </div>
    </Card>
  );
}
