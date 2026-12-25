import { CalendarPlus, Clock, MapPin } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { BrandTheme } from "@/components/brand-theme";
import { Card, buttonClasses } from "@/components/ui";
import { getT, type Locale } from "@/lib/i18n/core";
import { LanguageSwitcher } from "@/app/(auth)/language-switcher";
import type { PublicEvent } from "../public-service";
import { DateBadge, KindChip, RichText } from "./bits";
import { longDateL, whenLabelL } from "./i18n";

type PublicTenant = PublicEvent["tenant"];

/** Rahmen der öffentlichen Seiten: Verein, Inhalt, Sprachwahl. Keine Navigation, kein Konto nötig. */
export function PublicShell({ tenant, publicToken, locale, base = "/e", children }: { tenant: PublicTenant | null; publicToken: string | null; /** Pfad, unter dem das Logo liegt */ base?: "/e" | "/r"; locale: Locale; children: React.ReactNode }) {
  const t = getT(locale);
  return (
    <div className="flex min-h-dvh flex-col">
      <BrandTheme brandColor={tenant?.brandColor} brandColor2={tenant?.brandColor2} />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pb-10 pt-6">
        {tenant ? (
          <div className="animate-fade mb-5 flex items-center gap-3">
            <Avatar name={tenant.name} src={tenant.logoPath && publicToken ? `${base}/${publicToken}/logo?v=${tenant.updatedAt.getTime()}` : null} size={44} tone="soft" className="rounded-control" />
            <p className="min-w-0 truncate font-semibold">{tenant.name}</p>
          </div>
        ) : null}
        {children}
      </main>
      <footer className="space-y-1 px-4 pb-6 text-center text-xs text-ink-3">
        <LanguageSwitcher locale={locale} label={t("shell.auth.language")} />
        <p>Standchef</p>
      </footer>
    </div>
  );
}

type PublicEventFacts = Pick<PublicEvent, "kind" | "startsAt" | "endsAt" | "allDay" | "location" | "isCancelled">;

export function PublicEventCard({ event: e, title, description, icsHref, locale }: { event: PublicEventFacts; title: string; description: string | null; icsHref: string | null; locale: Locale }) {
  const t = getT(locale);
  return (
    <Card className="animate-rise p-4">
      <h1 className="text-2xl font-semibold leading-tight tracking-tight">{title}</h1>
      <div className="mt-4 flex gap-4">
        <DateBadge date={e.startsAt} size="lg" muted={e.isCancelled} locale={locale} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <KindChip kind={e.kind} locale={locale} />
          <p className="font-medium leading-snug">{longDateL(e.startsAt, locale)}</p>
          <p className="flex items-center gap-1.5 text-sm text-ink-2"><Clock className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />{whenLabelL(e, locale)}</p>
          {e.location ? (
            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.location)}`} target="_blank" rel="noopener noreferrer" className="flex items-start gap-1.5 text-sm text-ink-2 underline-offset-2 hover:underline">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden /><span className="break-words">{e.location}</span>
            </a>
          ) : null}
        </div>
      </div>
      {description ? <RichText text={description} className="mt-4 border-t border-line pt-4 text-[15px] leading-relaxed text-ink-2" /> : null}
      {icsHref ? <a href={icsHref} download className={buttonClasses("secondary", "md", "mt-4 w-full")}><CalendarPlus className="h-4 w-4" aria-hidden /> {t("money.events.detail.toCalendar")}</a> : null}
    </Card>
  );
}
