import type { Metadata } from "next";
import Link from "next/link";
import { Ban, CalendarX2 } from "lucide-react";
import { Alert, Card, SectionTitle } from "@/components/ui";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getRequestLocale, getT } from "@/lib/i18n";
import { formatMoneyLocale } from "@/lib/i18n/core";
import { displayContent } from "@/modules/ai/content/service";
import { nowDate } from "@/modules/events/queries";
import { freeSeats, publicEventState } from "@/modules/events/public";
import { countSeats, findPublicEvent } from "@/modules/events/public-service";
import { eventCurrency, getEventProviderKey } from "@/modules/events/guest-payment-service";
import { deadlineLabelL } from "@/modules/events/ui/i18n";
import { PublicSignUpForm } from "@/modules/events/ui/guest-form";
import { PublicEventCard, PublicShell } from "@/modules/events/ui/public-shell";

export const dynamic = "force-dynamic";

type Params = Promise<{ token: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const e = await findPublicEvent((await params).token);
  const t = getT(await getRequestLocale());
  return {
    title: e ? `${e.title} · ${e.tenant.name}` : t("club.guest.linkInvalid"),
    description: e ? t("club.guest.metaText", { club: e.tenant.name }) : undefined,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/** Öffentliche Anmeldung zu einem Anlass: ohne Konto, ohne App-Rahmen, Zugang über den Link. */
export default async function PublicEventPage({ params }: { params: Params }) {
  const { token } = await params;
  const [e, locale, user] = await Promise.all([findPublicEvent(token), getRequestLocale(), getCurrentUser()]);
  const t = getT(locale);
  if (!e) {
    return (
      <PublicShell tenant={null} publicToken={null} locale={locale}>
        <Card className="mt-10 p-8 text-center">
          <CalendarX2 className="mx-auto h-8 w-8 text-ink-3" aria-hidden />
          <h1 className="mt-3 font-semibold">{t("club.guest.linkInvalid")}</h1>
          <p className="mt-1 text-sm text-ink-3">{t("club.guest.linkInvalidText")}</p>
        </Card>
      </PublicShell>
    );
  }
  const [taken, shown] = await Promise.all([
    countSeats(db, e.id),
    displayContent(e.tenantId, "event", [{ id: e.id, sources: { title: e.title, description: e.description } }], locale).then((m) => m.get(e.id)),
  ]);
  const free = freeSeats(e.capacity, taken);
  const state = publicEventState(e, free, nowDate());
  const price = e.guestPriceCents ? { text: formatMoneyLocale(e.guestPriceCents, locale, await eventCurrency(e.tenantId)), online: !!(await getEventProviderKey(e.tenantId)) } : null;
  const isMember = !!user?.memberships.some((m) => m.tenantId === e.tenantId);
  return (
    <PublicShell tenant={e.tenant} publicToken={token} locale={locale}>
      {state === "cancelled" ? (
        <div className="animate-pop mb-4 flex items-start gap-3 rounded-card bg-danger px-4 py-3 text-white" role="status">
          <Ban className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <p className="font-semibold">{t("club.guest.err.cancelled")}</p>
        </div>
      ) : null}
      <PublicEventCard event={e} locale={locale} icsHref={state === "started" || state === "cancelled" ? null : `/e/${token}/ics`}
        title={(shown?.translated ? shown.fields.title : null) ?? e.title} description={shown?.translated ? (shown.fields.description ?? null) : e.description} />
      {state === "cancelled" ? null : (
        <>
          <SectionTitle>{t("club.guest.signup")}</SectionTitle>
          {isMember ? (
            <Alert tone="info" className="mb-3">
              {t("club.guest.memberHint")} <Link href={`/events/${e.id}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">{t("club.guest.memberLink")}</Link>
            </Alert>
          ) : null}
          {state === "open" || state === "full" ? (
            <>
              <p className="mb-3 text-sm text-ink-2">
                {t(state === "full" ? "club.wait.public.lead" : "club.guest.lead")}
                {free !== null && free > 0 && free <= 20 ? ` ${t(`club.guest.free.${free === 1 ? "one" : "other"}`, { n: free })}` : ""}
                {e.rsvpDeadline ? ` ${t("club.guest.until", { deadline: deadlineLabelL(e.rsvpDeadline, locale) })}` : ""}
              </p>
              {price ? (
                <Card className="mb-3 p-4">
                  <p className="font-semibold">{t("club.gpay.price", { price: price.text })}</p>
                  <p className="mt-0.5 text-sm text-ink-3">{t(price.online ? "club.gpay.priceOnline" : "club.gpay.priceOnsite")}</p>
                </Card>
              ) : null}
              <PublicSignUpForm token={token} free={free} />
            </>
          ) : (
            <Card className="p-4">
              <p className="font-medium">{t(`club.guest.err.${state}`)}</p>
              <p className="mt-1 text-sm text-ink-3">{t("club.guest.closedText", { club: e.tenant.name })}{e.tenant.replyToEmail ? <> <a className="text-accent underline underline-offset-2" href={`mailto:${e.tenant.replyToEmail}`}>{e.tenant.replyToEmail}</a></> : null}</p>
            </Card>
          )}
        </>
      )}
    </PublicShell>
  );
}
