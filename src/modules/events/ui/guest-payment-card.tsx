import { CheckCircle2 } from "lucide-react";
import { Alert, Card, SectionTitle } from "@/components/ui";
import { formatMoneyLocale, getT, type Locale } from "@/lib/i18n/core";
import { providerLabel } from "@/lib/payments/catalog";
import { PaymentStatusPoller } from "@/lib/payments/ui/status-poller";
import type { GuestBalance } from "../guest-payment";
import type { GuestPayState } from "../guest-payment-service";
import { PayGuestButton } from "./guest-payment-buttons";

/** Bezahlung auf der persönlichen Seite einer Anmeldung ohne Konto. `back`: Rückkehr vom Zahlungsanbieter. */
export function GuestPaymentCard({ guest, balance: b, providerKey, state, back, locale }: {
  guest: { manageToken: string; status: string; persons: number; unitPriceCents: number | null; currency: string };
  balance: GuestBalance; providerKey: string | null; state: GuestPayState; back: "done" | "cancelled" | null; locale: Locale;
}) {
  const t = getT(locale);
  const money = (cents: number) => formatMoneyLocale(cents, locale, guest.currency);
  if (!b.dueCents && !b.surplusCents && !(guest.status === "WAITING" && guest.unitPriceCents)) return null;
  const checking = back === "done" && state === "PENDING";
  const review = state === "REVIEW";
  return (
    <>
      <SectionTitle>{t("club.gpay.title")}</SectionTitle>
      <Card className="space-y-3 p-4">
        {checking ? <div role="status"><p className="font-medium">{t("club.gpay.checking")}</p><PaymentStatusPoller locale={locale} /></div> : null}
        {b.openCents > 0 && !checking && back ? <Alert tone={back === "done" ? "error" : "info"}>{t(review ? "club.gpay.review" : back === "done" ? "club.gpay.failed" : "club.gpay.cancelled")}</Alert> : null}
        {b.surplusCents > 0 ? <Alert tone="info">{t("club.gpay.surplus", { amount: money(b.surplusCents) })}</Alert> : null}
        {b.openCents > 0 ? (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <p className="font-medium">{t("club.gpay.open")}</p>
                <p className="text-sm text-ink-3">{t("club.gpay.calc", { n: guest.persons, price: money(guest.unitPriceCents ?? 0) })}</p>
                {b.paidCents > 0 ? <p className="text-sm text-ink-3">{t("club.gpay.already", { amount: money(b.paidCents) })}</p> : null}
              </div>
              <p className="shrink-0 text-2xl font-semibold tabular-nums">{money(b.openCents)}</p>
            </div>
            {checking || review ? null : providerKey ? (
              <>
                <PayGuestButton manageToken={guest.manageToken} />
                <p className="text-xs text-ink-3">{t("club.gpay.via", { provider: providerLabel(providerKey) })} {t("club.gpay.orOnsite")}</p>
              </>
            ) : <p className="text-sm text-ink-2">{t("club.gpay.onsite")}</p>}
          </>
        ) : b.dueCents > 0 ? (
          <p className="flex items-center gap-2 font-medium" role="status"><CheckCircle2 className="h-5 w-5 shrink-0 text-ok" aria-hidden /> {t("club.gpay.paid", { amount: money(b.dueCents) })}</p>
        ) : guest.status === "WAITING" && guest.unitPriceCents ? <p className="text-sm text-ink-2">{t("club.gpay.waiting", { price: money(guest.unitPriceCents) })}</p> : null}
      </Card>
    </>
  );
}
