import type { Metadata } from "next";
import { CheckCircle2, LinkIcon, UserMinus } from "lucide-react";
import { Alert, Card, LinkButton, SectionTitle } from "@/components/ui";
import { db } from "@/lib/db";
import { getRequestLocale, getT } from "@/lib/i18n";
import { nowDate } from "@/modules/events/queries";
import { MAX_PUBLIC_PERSONS, canCancelGuest, freeSeats, publicEventState, publicSignupPath } from "@/modules/events/public";
import { countSeats, findGuest } from "@/modules/events/public-service";
import { CancelGuestButton } from "@/modules/events/ui/guest-buttons";
import { GuestEditForm } from "@/modules/events/ui/guest-form";
import { PublicEventCard, PublicShell } from "@/modules/events/ui/public-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.guest.mineTitle"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** Eigene Anmeldung ohne Konto: ansehen, ändern, abmelden. Zugang nur über den persönlichen Link. */
export default async function GuestPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string }> }) {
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
  const now = nowDate();
  const active = g.status === "CONFIRMED";
  const state = publicEventState({ ...e, publicSignup: e.publicSignup || g.source === "CLUB" }, null, now);
  const free = active && state === "open" ? freeSeats(e.capacity, await countSeats(db, e.id, { exceptGuestId: g.id })) : null;
  return (
    <PublicShell tenant={e.tenant} publicToken={e.publicToken} locale={locale}>
      <Card className={`animate-pop mb-4 flex items-start gap-3 p-4 ${active && !e.isCancelled ? "border-ok/40 bg-ok/10" : ""}`} role="status">
        {active && !e.isCancelled ? <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-ok" aria-hidden /> : <UserMinus className="mt-0.5 h-6 w-6 shrink-0 text-ink-3" aria-hidden />}
        <div className="min-w-0">
          <h2 className="font-semibold">{e.isCancelled ? t("club.guest.err.cancelled") : active ? t("club.guest.youAreIn", { name: g.name }) : t("club.guest.youAreOut")}</h2>
          {active && !e.isCancelled ? (
            <p className="mt-0.5 text-sm text-ink-2">
              {t(`club.guest.persons.${g.persons === 1 ? "one" : "other"}`, { n: g.persons })}
              {sp.new && g.email ? <>. {t("club.guest.mailSent", { email: g.email })}</> : null}
            </p>
          ) : null}
          {!active && !e.isCancelled && e.publicToken && publicEventState(e, null, now) === "open" ? (
            <LinkButton href={publicSignupPath(e.publicToken)} variant="secondary" className="mt-3">{t("club.guest.again")}</LinkButton>
          ) : null}
        </div>
      </Card>
      <PublicEventCard event={e} title={e.title} description={e.description} icsHref={active && !e.isCancelled && e.publicToken ? `/e/${e.publicToken}/ics` : null} locale={locale} />
      {active && canCancelGuest(e, now) ? (
        <>
          <SectionTitle>{t("club.guest.change")}</SectionTitle>
          <Card className="space-y-4 p-4">
            {state === "open" ? (
              <GuestEditForm manageToken={token} defaults={{ name: g.name, phone: g.phone ?? "", persons: g.persons, note: g.note ?? "" }} max={Math.max(g.persons, Math.min(MAX_PUBLIC_PERSONS, free ?? MAX_PUBLIC_PERSONS))} />
            ) : (
              <Alert tone="info">{t("club.guest.onlyCancel")}</Alert>
            )}
            <CancelGuestButton manageToken={token} />
          </Card>
        </>
      ) : null}
      <p className="mt-6 text-xs text-ink-3">{t("club.guest.privacy")}</p>
    </PublicShell>
  );
}
