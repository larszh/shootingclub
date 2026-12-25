import QRCode from "qrcode";
import { ExternalLink, Phone, Printer } from "lucide-react";
import { Badge, Card, LinkButton, SectionTitle, buttonClasses } from "@/components/ui";
import { CopyButton } from "@/components/ui/controls";
import { appUrl } from "@/lib/mail";
import { getT, type Locale } from "@/lib/i18n/core";
import { publicSignupPath } from "../public";
import { PublicSignupSwitch, RemoveGuestButton } from "./guest-buttons";
import { ClubGuestForm } from "./guest-form";

export type ExternalGuest = { id: string; name: string; email: string | null; phone: string | null; persons: number; note: string | null; byClub: boolean };

/** Verwaltung «Anmeldung ohne Konto» auf der Anlass-Seite (nur events.manage): Link, QR-Code, Liste. */
export async function PublicSignupCard({ event, guests, isPast, locale }: { event: { id: string; publicSignup: boolean; publicToken: string | null; isCancelled: boolean; capacity: number | null }; guests: ExternalGuest[]; isPast: boolean; locale: Locale }) {
  const t = getT(locale);
  const on = event.publicSignup && !!event.publicToken;
  const url = on ? appUrl(publicSignupPath(event.publicToken!)) : null;
  const qr = url ? await QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 360 }) : null;
  const persons = guests.reduce((a, g) => a + g.persons, 0);
  if (isPast && !guests.length) return null;
  return (
    <>
      <SectionTitle>{t("club.guest.admin.title")}</SectionTitle>
      <Card className="animate-rise p-4">
        {url && qr && !isPast ? (
          <div className="flex flex-col gap-4 sm:flex-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={t("club.guest.admin.qrAlt")} className="h-40 w-40 shrink-0 self-center rounded-control border border-line bg-white p-2" />
            <div className="min-w-0 flex-1">
              <Badge tone="ok">{t("club.guest.admin.active")}</Badge>
              <p className="mt-2 text-sm text-ink-2">{t("club.guest.admin.linkText")}</p>
              <p className="mt-2 break-all rounded-control bg-surface-2 px-3 py-2 font-mono text-xs">{url}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <CopyButton text={url} label={t("club.guest.admin.copy")} className="h-11" />
                <LinkButton href={publicSignupPath(event.publicToken!)} target="_blank" rel="noopener noreferrer" variant="secondary" prefetch={false}><ExternalLink className="h-4 w-4" aria-hidden /> {t("club.guest.admin.open")}</LinkButton>
                <LinkButton href={`/events/${event.id}/poster`} target="_blank" variant="secondary" prefetch={false}><Printer className="h-4 w-4" aria-hidden /> {t("club.guest.admin.poster")}</LinkButton>
                <PublicSignupSwitch eventId={event.id} on />
              </div>
            </div>
          </div>
        ) : !isPast && !event.isCancelled ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-2">{t("club.guest.admin.offText")}</p>
            <PublicSignupSwitch eventId={event.id} on={false} />
          </div>
        ) : null}

        {guests.length ? (
          <div className="mt-4 border-t border-line pt-3 first:mt-0 first:border-0 first:pt-0">
            <p className="text-sm font-medium">{t(`club.guest.admin.count.${guests.length === 1 ? "one" : "other"}`, { n: guests.length, persons })}</p>
            <ul className="mt-1 divide-y divide-line">
              {guests.map((g) => (
                <li key={g.id} className="flex items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{g.name}{g.persons > 1 ? <span className="font-normal text-ink-3"> · {t("club.guest.persons.other", { n: g.persons })}</span> : null}</p>
                    <p className="truncate text-xs text-ink-3">{[g.email, g.byClub ? t("club.guest.admin.byClub") : null].filter(Boolean).join(" · ")}</p>
                    {g.note ? <p className="break-words text-xs text-ink-2">«{g.note}»</p> : null}
                  </div>
                  {g.phone ? <a href={`tel:${g.phone.replace(/[^+0-9]/g, "")}`} className={buttonClasses("ghost", "md", "w-11 shrink-0 px-0")} aria-label={t("club.guest.admin.callAria", { name: g.name })}><Phone className="h-4 w-4" aria-hidden /></a> : null}
                  <RemoveGuestButton guestId={g.id} name={g.name} />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-3">{t("club.guest.admin.retention")}</p>
          </div>
        ) : null}

        {!event.isCancelled && !isPast ? (
          <details className="mt-4 border-t border-line pt-1">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">{t("club.guest.admin.addTitle")}</summary>
            <p className="mb-3 text-xs text-ink-3">{t("club.guest.admin.addText")}</p>
            <ClubGuestForm eventId={event.id} limited={event.capacity !== null} />
          </details>
        ) : null}
      </Card>
    </>
  );
}
