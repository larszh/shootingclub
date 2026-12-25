import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { appUrl } from "@/lib/mail";
import { PrintShell } from "@/components/invoice-document";
import { PrintButton } from "@/components/print-button";
import { getRequestLocale, getT, getTenantLocale } from "@/lib/i18n";
import { formatMoneyLocale } from "@/lib/i18n/core";
import { eventCurrency } from "@/modules/events/guest-payment-service";
import { publicSignupPath } from "@/modules/events/public";
import { getEventForEdit, requireEventsPermission } from "@/modules/events/queries";
import { deadlineLabelL, longDateL, whenLabelL } from "@/modules/events/ui/i18n";

export async function generateMetadata() {
  return { title: getT(await getRequestLocale())("club.guest.poster.title") };
}

/** A4-Aushang mit QR-Code zur Anmeldung ohne Konto (in der Sprache des Vereins). */
export default async function EventPosterPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEventsPermission("events.manage");
  const e = await getEventForEdit(ctx.tenant.id, (await params).id);
  if (!e?.publicSignup || !e.publicToken || e.isCancelled) notFound();
  const ui = getT(await getRequestLocale());
  const locale = await getTenantLocale(ctx.tenant.id);
  const t = getT(locale);
  const url = appUrl(publicSignupPath(e.publicToken));
  const qr = await QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 900 });
  return (
    <PrintShell title={ui("club.guest.poster.title")} subtitle={ui("club.guest.poster.sub")} action={<PrintButton />}>
      <div className="flex h-[296mm] w-[210mm] flex-col items-center overflow-hidden bg-white px-[18mm] py-[20mm] text-center text-neutral-900 shadow print:shadow-none">
        <div className="text-[13pt] uppercase tracking-[0.2em] text-neutral-500">{ctx.tenant.name}</div>
        <h1 className="mt-4 line-clamp-3 text-[32pt] font-bold leading-tight">{e.title}</h1>
        <p className="mt-4 text-[17pt] font-semibold">{longDateL(e.startsAt, locale)}</p>
        <p className="mt-1 text-[15pt] text-neutral-700">{whenLabelL(e, locale)}</p>
        {e.location ? <p className="mt-1 text-[15pt] text-neutral-700">{e.location}</p> : null}
        {e.guestPriceCents ? <p className="mt-1 text-[15pt] text-neutral-700">{t("club.gpay.price", { price: formatMoneyLocale(e.guestPriceCents, locale, await eventCurrency(ctx.tenant.id)) })}</p> : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt={t("club.guest.admin.qrAlt")} className="mt-10 h-[95mm] w-[95mm]" />
        <p className="mt-5 text-[16pt] font-semibold">{t("club.guest.poster.scan")}</p>
        <p className="mt-1 text-[12pt] text-neutral-600">{t("club.guest.poster.noAccount")}</p>
        <p className="mt-3 break-all font-mono text-[10pt] text-neutral-500">{url}</p>
        {e.rsvpDeadline ? <p className="mt-auto text-[12pt] text-neutral-700">{t("club.guest.until", { deadline: deadlineLabelL(e.rsvpDeadline, locale) })}</p> : null}
      </div>
    </PrintShell>
  );
}
