import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { appUrl } from "@/lib/mail";
import { PrintShell } from "@/components/invoice-document";
import { PrintButton } from "@/components/print-button";
import { getRequestLocale, getT, getTenantLocale } from "@/lib/i18n";
import { requirePermission } from "@/lib/tenant";
import { publicBookingPath } from "@/modules/bookings/guest";
import { findPublicBooking } from "@/modules/bookings/public-service";
import { getBookingSettings } from "@/modules/bookings/queries";

export async function generateMetadata() {
  return { title: getT(await getRequestLocale())("club.guest.admin.poster") };
}

/** A4-Aushang mit QR-Code zum Reservieren ohne Konto (in der Sprache des Vereins). */
export default async function BookingPosterPage() {
  const ctx = await requirePermission("tenant.manage");
  const { guestToken } = await getBookingSettings(ctx.tenant.id);
  const p = guestToken ? await findPublicBooking(guestToken) : null;
  if (!p) notFound();
  const ui = getT(await getRequestLocale());
  const t = getT(await getTenantLocale(ctx.tenant.id));
  const url = appUrl(publicBookingPath(guestToken!));
  const qr = await QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 900 });
  return (
    <PrintShell title={ui("club.guest.admin.poster")} subtitle={ui("club.guest.poster.sub")} action={<PrintButton />}>
      <div className="flex h-[296mm] w-[210mm] flex-col items-center overflow-hidden bg-white px-[18mm] py-[20mm] text-center text-neutral-900 shadow print:shadow-none">
        <div className="text-[13pt] uppercase tracking-[0.2em] text-neutral-500">{ctx.tenant.name}</div>
        <h1 className="mt-4 text-[32pt] font-bold leading-tight">{t("club.gbook.title")}</h1>
        <p className="mt-4 line-clamp-4 text-[15pt] text-neutral-700">{p.resources.map((r) => r.name).join(" · ")}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt={t("club.gbook.admin.qrAlt")} className="mt-12 h-[95mm] w-[95mm]" />
        <p className="mt-5 text-[16pt] font-semibold">{t("club.gbook.posterScan")}</p>
        <p className="mt-1 text-[12pt] text-neutral-600">{t("club.guest.poster.noAccount")}</p>
        <p className="mt-3 break-all font-mono text-[10pt] text-neutral-500">{url}</p>
      </div>
    </PrintShell>
  );
}
