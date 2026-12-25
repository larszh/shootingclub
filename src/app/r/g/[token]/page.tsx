import type { Metadata } from "next";
import { CalendarPlus, CheckCircle2, CreditCard, Hourglass, LinkIcon, XCircle } from "lucide-react";
import { Alert, Card, LinkButton, buttonClasses } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import { formatDateTime, formatMoneyLocale } from "@/lib/i18n/core";
import { providerLabel } from "@/lib/payments/catalog";
import { onlineRefundableCents } from "@/lib/payments/refund-rules";
import { PaymentStatusPoller } from "@/lib/payments/ui/status-poller";
import { nowDate } from "@/modules/events/queries";
import { PublicShell } from "@/modules/events/ui/public-shell";
import { RichText } from "@/modules/events/ui/bits";
import { guestMayCancel } from "@/modules/sharing/logic";
import { payDeadline, publicBookingPath } from "@/modules/bookings/guest";
import { discountReasonLabel } from "@/modules/bookings/i18n";
import { verifyBookingPayment } from "@/modules/bookings/payment-flow";
import { personsSuffix } from "@/modules/bookings/pricing";
import { findGuestBooking, guestProviderKey, guestWhen, loadGuestBooking } from "@/modules/bookings/public-service";
import { expireUnpaidOnlineBookings, getBookingSettings } from "@/modules/bookings/queries";
import { formatDuration } from "@/modules/bookings/types";
import { CancelGuestBookingButton, PayGuestBookingButton } from "@/modules/bookings/ui/guest-buttons";
import { ResourceIcon } from "@/modules/bookings/ui/resource-icon";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.gbook.mineTitle"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** Eigene Reservation ohne Konto: ansehen, bezahlen, stornieren. Zugang nur über den persönlichen Link. */
export default async function GuestBookingPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string; pay?: string }> }) {
  const [{ token }, sp, locale] = await Promise.all([params, searchParams, getRequestLocale()]);
  const t = getT(locale);
  const head = await findGuestBooking(token);
  // Zuerst die Zahlung prüfen, dann verfallen lassen, dann frisch lesen
  const check = head && sp.pay === "done" ? await verifyBookingPayment(head.id) : null;
  if (head && payDeadline(head)) await expireUnpaidOnlineBookings(head.tenantId);
  const b = head ? await loadGuestBooking(token) : null;
  if (!b) {
    return (
      <PublicShell tenant={null} publicToken={null} locale={locale}>
        <Card className="mt-10 p-8 text-center">
          <LinkIcon className="mx-auto h-8 w-8 text-ink-3" aria-hidden />
          <h1 className="mt-3 font-semibold">{t("club.guest.linkInvalid")}</h1>
          <p className="mt-1 text-sm text-ink-3">{t("club.gbook.mineGone")}</p>
        </Card>
      </PublicShell>
    );
  }
  const settings = await getBookingSettings(b.tenantId);
  const now = nowDate();
  const money = (cents: number) => formatMoneyLocale(cents, locale, b.currency);
  const deadline = payDeadline(b);
  const active = b.status === "PENDING" || b.status === "CONFIRMED";
  const past = b.endsAt.getTime() < now.getTime();
  const state = b.status === "PENDING" ? "pending" : b.status === "CONFIRMED" ? (deadline ? "pay" : "ok") : b.status === "REJECTED" ? "rejected" : "cancelled";
  const providerKey = deadline ? await guestProviderKey(b.tenantId, settings.onlineProvider) : null;
  const review = !!check && "needsReview" in check && !!check.needsReview;
  const checking = !!deadline && check?.status === "PENDING" && !review;
  const cancel = guestMayCancel(b, settings.cancellationHours, now);
  const refundable = b.paymentStatus === "PAID" ? onlineRefundableCents(b.payments) : 0;
  const cancelText = b.paymentStatus !== "PAID" ? t("club.gbook.cancelText") : refundable && settings.autoRefund ? t("club.cancel.back", { amount: money(refundable) }) : t("club.cancel.clubDecides");
  const publicToken = settings.guestEnabled ? settings.guestToken : null;
  const tone = state === "ok" ? "border-ok/40 bg-ok/10" : state === "pending" || state === "pay" ? "border-warn/40 bg-warn/10" : "";
  return (
    <PublicShell tenant={b.tenant} publicToken={publicToken} base="/r" locale={locale}>
      <Card className={`animate-pop mb-4 flex items-start gap-3 p-4 ${tone}`} role="status">
        {state === "ok" ? <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-ok" aria-hidden /> : state === "pending" ? <Hourglass className="mt-0.5 h-6 w-6 shrink-0 text-warn" aria-hidden /> : state === "pay" ? <CreditCard className="mt-0.5 h-6 w-6 shrink-0 text-warn" aria-hidden /> : <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-ink-3" aria-hidden />}
        <div className="min-w-0">
          <h1 className="font-semibold">{t(`club.gbook.state.${state}`)}</h1>
          <p className="mt-0.5 text-sm text-ink-2">
            {state === "rejected" && b.adminNote ? t("club.gbook.mail.reason", { reason: b.adminNote }) : t(`club.gbook.stateText.${state}`, { club: b.tenant.name, deadline: deadline ? formatDateTime(deadline, locale) : "" })}
            {sp.new && active && b.guestEmail ? ` ${t("club.gbook.mailSent", { email: b.guestEmail })}` : ""}
          </p>
        </div>
      </Card>

      <Card className="animate-rise p-4">
        <div className="flex items-start gap-3">
          <ResourceIcon kind={b.resource.kind} size={40} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold leading-tight">{b.resource.name}</h2>
            <p className="mt-1 text-sm text-ink-2">{guestWhen(b, locale)}</p>
            <p className="text-sm text-ink-3">{[formatDuration(b.durationMinutes, t), personsSuffix(b, t)].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <dl className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-ink-3">{t("bookings.detail.bookedBy")}</dt><dd className="text-right font-medium">{b.guestName}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-ink-3">{t("bookings.detail.price")}</dt><dd className="text-right font-medium tabular-nums">{b.totalCents ? money(b.totalCents) : t("bookings.free")}{b.discountReason ? <span className="block text-xs font-normal text-ok">{discountReasonLabel(b.discountReason, t)}</span> : null}</dd></div>
          {b.note ? <div className="flex justify-between gap-4"><dt className="text-ink-3">{t("bookings.detail.note")}</dt><dd className="min-w-0 break-words text-right">{b.note}</dd></div> : null}
        </dl>
        {active && !past ? <a href={`/r/g/${token}/ics`} download className={buttonClasses("secondary", "md", "mt-4 w-full")}><CalendarPlus className="h-4 w-4" aria-hidden /> {t("bookings.detail.addCalendar")}</a> : null}
      </Card>

      {b.totalCents ? (
        <Card className="mt-4 space-y-3 p-4">
          <h2 className="font-semibold">{t("club.gpay.title")}</h2>
          {checking ? <div role="status"><p className="font-medium">{t("club.gpay.checking")}</p><PaymentStatusPoller locale={locale} /></div> : null}
          {deadline && !checking && (sp.pay === "done" || sp.pay === "cancelled") ? <Alert tone={sp.pay === "done" ? "error" : "info"}>{t(review ? "club.gpay.review" : sp.pay === "done" ? "club.gbook.payFailed" : "club.gbook.payStopped")}</Alert> : null}
          {b.paymentStatus === "PAID" && active ? <p className="flex items-center gap-2 font-medium"><CheckCircle2 className="h-5 w-5 shrink-0 text-ok" aria-hidden /> {t("club.gpay.paid", { amount: money(b.totalCents) })}</p>
            : b.paymentStatus === "PAID" ? <Alert tone="info">{t("club.gpay.surplus", { amount: money(refundable || b.totalCents) })}</Alert>
              : b.paymentStatus === "REFUNDED" ? <p className="text-sm text-ink-2">{t("club.gbook.refunded", { amount: money(b.totalCents) })}</p>
                : deadline ? (checking || review ? null : providerKey ? (
                  <>
                    <PayGuestBookingButton manageToken={token} />
                    <p className="text-xs text-ink-3">{t("club.gpay.via", { provider: providerLabel(providerKey) })}</p>
                  </>
                ) : <p className="text-sm text-ink-2">{t("club.gbook.err.notAvailable")}</p>)
                  : !active ? <p className="text-sm text-ink-2">{t("club.gbook.nothingDue")}</p>
                    : <p className="text-sm text-ink-2">{t(b.paymentMethod === "ONLINE" ? "club.gbook.payLater" : "club.gpay.onsite")}</p>}
        </Card>
      ) : null}

      {settings.guestInfo && active && !past ? <Card className="mt-4 p-4"><RichText text={settings.guestInfo} className="text-sm leading-relaxed text-ink-2" /></Card> : null}

      {active && !past ? (
        <div className="mt-4">
          {cancel.ok ? <CancelGuestBookingButton manageToken={token} text={cancelText} /> : <p className="text-sm text-ink-3">{t("bookings.err.cancelDeadline", { hours: settings.cancellationHours })}</p>}
        </div>
      ) : publicToken ? <LinkButton href={publicBookingPath(publicToken)} variant="secondary" className="mt-4 w-full">{t("club.gbook.again")}</LinkButton> : null}
      {b.tenant.replyToEmail ? <p className="mt-4 text-sm text-ink-3">{t("club.gbook.questions")} <a className="text-accent underline underline-offset-2" href={`mailto:${b.tenant.replyToEmail}`}>{b.tenant.replyToEmail}</a></p> : null}
      <p className="mt-6 text-xs text-ink-3">{t("club.gbook.privacy")}</p>
    </PublicShell>
  );
}
