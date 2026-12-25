import type { Metadata } from "next";
import Link from "next/link";
import { CalendarX2 } from "lucide-react";
import { Alert, Card } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { getRequestLocale, getT } from "@/lib/i18n";
import { todayZurich } from "@/lib/time";
import { findPublicBooking } from "@/modules/bookings/public-service";
import { BookingWizard } from "@/modules/bookings/ui/booking-wizard";
import { RichText } from "@/modules/events/ui/bits";
import { PublicShell } from "@/modules/events/ui/public-shell";

export const dynamic = "force-dynamic";

type Params = Promise<{ token: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const p = await findPublicBooking((await params).token);
  const t = getT(await getRequestLocale());
  return { title: p ? `${t("club.gbook.title")} · ${p.tenant.name}` : t("club.guest.linkInvalid"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** Öffentliche Reservation: ohne Konto, ohne App-Rahmen, Zugang über den Link des Vereins. */
export default async function PublicBookingPage({ params }: { params: Params }) {
  const { token } = await params;
  const [p, locale, user] = await Promise.all([findPublicBooking(token), getRequestLocale(), getCurrentUser()]);
  const t = getT(locale);
  if (!p) {
    return (
      <PublicShell tenant={null} publicToken={null} locale={locale}>
        <Card className="mt-10 p-8 text-center">
          <CalendarX2 className="mx-auto h-8 w-8 text-ink-3" aria-hidden />
          <h1 className="mt-3 font-semibold">{t("club.guest.linkInvalid")}</h1>
          <p className="mt-1 text-sm text-ink-3">{t("club.gbook.err.gone")}</p>
        </Card>
      </PublicShell>
    );
  }
  const { settings: s, resources, tenant } = p;
  const isMember = !!user?.memberships.some((m) => m.tenantId === tenant.id);
  return (
    <PublicShell tenant={tenant} publicToken={token} base="/r" locale={locale}>
      <h1 className="text-2xl font-semibold leading-tight tracking-tight">{t("club.gbook.title")}</h1>
      <p className="mt-1 text-sm text-ink-2">{t("club.gbook.lead")}</p>
      {s.guestInfo ? <Card className="mt-4 p-4"><RichText text={s.guestInfo} className="text-sm leading-relaxed text-ink-2" /></Card> : null}
      {isMember ? (
        <Alert tone="info" className="mt-4">
          {t("club.gbook.memberHint")} <Link href="/bookings" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">{t("club.gbook.memberLink")}</Link>
        </Alert>
      ) : null}
      <div className="mt-5">
        {resources.length ? (
          <BookingWizard
            guest={{ token, clubName: tenant.name, pay: p.pay }}
            resources={resources.map((r) => ({ id: r.id, name: r.name, kind: r.kind, capacity: r.capacity, maxPersons: r.maxPersons, description: r.description, durationOptions: r.durationOptions }))}
            settings={{
              currency: s.currency, durationOptions: s.durationOptions, allowInvoice: false, allowOnline: !!p.providerKey, onlineProvider: p.providerKey ?? "NONE", approvalRequired: p.approval,
              lastMinuteDiscountPercent: s.lastMinuteDiscountPercent, lastMinuteWindowHours: s.lastMinuteWindowHours, maxAdvanceDays: s.maxAdvanceDays, cancellationHours: s.cancellationHours,
              personPricing: s.personPricing, maxPersons: s.maxPersons, flatExclusive: s.flatExclusive, capacityPerPerson: s.capacityPerPerson,
            }}
            today={todayZurich()}
            locale={locale}
          />
        ) : <Card className="p-4 text-sm text-ink-2">{t("club.gbook.nothing", { club: tenant.name })}</Card>}
      </div>
    </PublicShell>
  );
}
