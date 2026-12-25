import type { Metadata } from "next";
import { CheckCircle2, Hourglass, LinkIcon, UserMinus } from "lucide-react";
import { Alert, Card, LinkButton, SectionTitle } from "@/components/ui";
import { db } from "@/lib/db";
import { getRequestLocale, getT } from "@/lib/i18n";
import { nowDate } from "@/modules/events/queries";
import { MAX_PUBLIC_PERSONS, canCancelGuest, freeSeats, publicEventState, publicSignupPath } from "@/modules/events/public";
import { countSeats, findGuest } from "@/modules/events/public-service";
import { guestKey, waitlistPosition } from "@/modules/events/waitlist";
import { loadWaitlist } from "@/modules/events/waitlist-service";
import { getEventProviderKey, getGuestBalance, refreshGuestPayment } from "@/modules/events/guest-payment-service";
import { GuestPaymentCard } from "@/modules/events/ui/guest-payment-card";
import { CancelGuestButton } from "@/modules/events/ui/guest-buttons";
import { GuestEditForm } from "@/modules/events/ui/guest-form";
import { PublicEventCard, PublicShell } from "@/modules/events/ui/public-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.guest.mineTitle"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** Eigene Anmeldung ohne Konto: ansehen, ändern, abmelden. Zugang nur über den persönlichen Link. */
export default async function GuestPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string; pay?: string }> }) {
  const [{ token }, sp, locale] = await Promise.all([params, searchParams, getRequestLocale()]);
  const t = getT(locale);
  const g = await findGuest(token);
  if (!g) {
    return (
      <PublicShell tenant={null} publicToken={null} locale={locale}>
        <Card className="mt-10 p-8 text-center">
          <LinkIcon className="mx-auto h-8 w-8 text-ink-3" aria-hidden />
          <h1 className="mt-3 font-semibold">{t("club.guest.linkInvalid")}</h1>
          <p className="mt-1 text-sm text-ink-3">{t("club.guest.mineGone")}</p>
        </Card>
      </PublicShell>
    );
  }
  const e = g.event;
  const back = sp.pay === "done" || sp.pay === "cancelled" ? sp.pay : null;
  const payState = back === "done" ? await refreshGuestPayment(g.id) : null;
  const balance = await getGuestBalance(g.id);
  const now = nowDate();
  const waiting = g.status === "WAITING";
  const active = g.status === "CONFIRMED" || waiting;
  const position = waiting ? waitlistPosition(await loadWaitlist(db, e.id), guestKey(g.id)) : null;
  const state = publicEventState({ ...e, publicSignup: e.publicSignup || g.source === "CLUB" }, null, now);
  const free = active && !waiting && state === "open" ? freeSeats(e.capacity, await countSeats(db, e.id, { exceptGuestId: g.id })) : null;
  return (
    <PublicShell tenant={e.tenant} publicToken={e.publicToken} locale={locale}>
      <Card className={`animate-pop mb-4 flex items-start gap-3 p-4 ${active && !e.isCancelled ? (waiting ? "border-warn/40 bg-warn/10" : "border-ok/40 bg-ok/10") : ""}`} role="status">
        {waiting && !e.isCancelled ? <Hourglass className="mt-0.5 h-6 w-6 shrink-0 text-warn" aria-hidden /> : active && !e.isCancelled ? <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-ok" aria-hidden /> : <UserMinus className="mt-0.5 h-6 w-6 shrink-0 text-ink-3" aria-hidden />}
        <div className="min-w-0">
          <h2 className="font-semibold">{e.isCancelled ? t("club.guest.err.cancelled") : waiting ? t("club.wait.public.youWait", { name: g.name }) : active ? t("club.guest.youAreIn", { name: g.name }) : t("club.guest.youAreOut")}</h2>
          {active && !e.isCancelled ? (
            <p className="mt-0.5 text-sm text-ink-2">
              {t(`club.guest.persons.${g.persons === 1 ? "one" : "other"}`, { n: g.persons })}
              {position ? <>. {t("club.wait.public.position", { n: position })}</> : null}
              {sp.new && g.email && !waiting ? <>. {t("club.guest.mailSent", { email: g.email })}</> : null}
            </p>
          ) : null}
          {!active && !e.isCancelled && e.publicToken && publicEventState(e, null, now) === "open" ? (
            <LinkButton href={publicSignupPath(e.publicToken)} variant="secondary" className="mt-3">{t("club.guest.again")}</LinkButton>
          ) : null}
        </div>
      </Card>
      <PublicEventCard event={e} title={e.title} description={e.description} icsHref={active && !waiting && !e.isCancelled && e.publicToken ? `/e/${e.publicToken}/ics` : null} locale={locale} />
      {balance ? <GuestPaymentCard guest={g} balance={balance} providerKey={balance.openCents ? await getEventProviderKey(e.tenantId) : null} state={payState} back={back} locale={locale} /> : null}
      {active && canCancelGuest(e, now) ? (
        <>
          <SectionTitle>{t("club.guest.change")}</SectionTitle>
          <Card className="space-y-4 p-4">
            {state === "open" ? (
              <GuestEditForm manageToken={token} defaults={{ name: g.name, phone: g.phone ?? "", persons: g.persons, note: g.note ?? "" }} max={Math.max(g.persons, Math.min(MAX_PUBLIC_PERSONS, free ?? MAX_PUBLIC_PERSONS))} />
            ) : (
              <Alert tone="info">{t("club.guest.onlyCancel")}</Alert>
            )}
            <CancelGuestButton manageToken={token} waiting={waiting} />
          </Card>
        </>
      ) : null}
      <p className="mt-6 text-xs text-ink-3">{t("club.guest.privacy")}</p>
    </PublicShell>
  );
}
