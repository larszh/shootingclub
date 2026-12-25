"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Fingerprint } from "lucide-react";
import { startAuthentication } from "@simplewebauthn/browser";
import { passkeyLoginAction, passkeyLoginOptionsAction } from "@/modules/core/passkey-actions";
import { Alert, Button } from "@/components/ui";
import { Spinner } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { isPasskeyAbort, usePasskeySupport } from "@/components/passkey-support";
import { isNavigationError, isNetworkError } from "@/lib/ui-feedback";

/** Anmelden ohne Passwort. Erscheint nur, wenn der Browser es kann. */
export function PasskeyLogin({ next }: { next?: string }) {
  const t = useT();
  const supported = usePasskeySupport();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!supported) return null;

  const run = () => start(async () => {
    setError(null);
    try {
      const options = await passkeyLoginOptionsAction();
      if (!options.ok) return setError(options.error);
      const response = await startAuthentication({ optionsJSON: options.data! });
      const res = await passkeyLoginAction(response, next ?? null);
      if (!res.ok) setError(res.error);
    } catch (e) {
      if (isNavigationError(e)) throw e;
      setError(t(isPasskeyAbort(e) ? "club.passkey.none" : isNetworkError(e) ? "bookings.common.offline" : "club.passkey.err.failed"));
    }
  });

  return (
    <div className="mt-4">
      <div className="flex items-center gap-3 text-xs text-ink-3" aria-hidden><span className="h-px flex-1 bg-line" />{t("club.passkey.or")}<span className="h-px flex-1 bg-line" /></div>
      <Button type="button" variant="secondary" size="lg" className="mt-4 w-full" disabled={pending} onClick={run}>
        {pending ? <Spinner /> : <Fingerprint className="h-5 w-5" aria-hidden />} {t(pending ? "club.passkey.waiting" : "club.passkey.login")}
      </Button>
      {error ? <Alert className="mt-3" icon={<AlertCircle className="h-4 w-4" />}>{error}</Alert> : null}
    </div>
  );
}
