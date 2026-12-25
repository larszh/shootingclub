import QRCode from "qrcode";
import { ExternalLink, Printer } from "lucide-react";
import { Badge, Card, LinkButton, PageHeader } from "@/components/ui";
import { CopyButton } from "@/components/ui/controls";
import { appUrl } from "@/lib/mail";
import { getRequestLocale, getT } from "@/lib/i18n";
import { providerLabel } from "@/lib/payments/catalog";
import { requirePermission } from "@/lib/tenant";
import { publicBookingPath } from "@/modules/bookings/guest";
import { guestProviderKey } from "@/modules/bookings/public-service";
import { getBookingSettings, listResources } from "@/modules/bookings/queries";
import { AdminBookingTabs } from "@/modules/bookings/ui/admin-tabs";
import { GuestSettingsForm } from "@/modules/bookings/ui/guest-settings-form";

export async function generateMetadata() {
  return { title: getT(await getRequestLocale())("club.gbook.admin.title") };
}

/** Reservieren ohne Konto: öffentlicher Link, QR-Code und Regeln. */
export default async function GuestBookingAdminPage() {
  const ctx = await requirePermission("tenant.manage");
  const t = getT(await getRequestLocale());
  const [settings, resources] = await Promise.all([getBookingSettings(ctx.tenant.id), listResources(ctx.tenant.id, { includeInactive: true })]);
  const provider = await guestProviderKey(ctx.tenant.id, settings.onlineProvider);
  const url = settings.guestEnabled && settings.guestToken ? appUrl(publicBookingPath(settings.guestToken)) : null;
  const qr = url ? await QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 360 }) : null;
  return (
    <div>
      <PageHeader title={t("club.gbook.admin.title")} subtitle={t("club.gbook.admin.sub")} back={{ href: "/admin/bookings", label: t("adm1.bk.title") }} />
      <AdminBookingTabs />
      {url && qr ? (
        <Card className="animate-rise mb-5 flex flex-col gap-4 p-4 sm:flex-row">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt={t("club.gbook.admin.qrAlt")} className="h-40 w-40 shrink-0 self-center rounded-control border border-line bg-white p-2" />
          <div className="min-w-0 flex-1">
            <Badge tone="ok">{t("club.guest.admin.active")}</Badge>
            <p className="mt-2 text-sm text-ink-2">{t("club.gbook.admin.linkText")}</p>
            <p className="mt-2 break-all rounded-control bg-surface-2 px-3 py-2 font-mono text-xs">{url}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <CopyButton text={url} label={t("club.guest.admin.copy")} className="h-11" />
              <LinkButton href={publicBookingPath(settings.guestToken!)} target="_blank" rel="noopener noreferrer" variant="secondary" prefetch={false}><ExternalLink className="h-4 w-4" aria-hidden /> {t("club.guest.admin.open")}</LinkButton>
              <LinkButton href="/bookings/poster" target="_blank" variant="secondary" prefetch={false}><Printer className="h-4 w-4" aria-hidden /> {t("club.guest.admin.poster")}</LinkButton>
            </div>
          </div>
        </Card>
      ) : null}
      {resources.length ? (
        <GuestSettingsForm settings={settings} resources={resources.map((r) => ({ id: r.id, name: r.name, kind: r.kind, isActive: r.isActive, guestBookable: r.guestBookable }))} provider={provider ? providerLabel(provider) : null} />
      ) : (
        <Card className="p-4">
          <p className="text-sm text-ink-2">{t("club.gbook.admin.needResource")}</p>
          <LinkButton href="/admin/bookings/resources/new" className="mt-3">{t("club.gbook.admin.addResource")}</LinkButton>
        </Card>
      )}
    </div>
  );
}
