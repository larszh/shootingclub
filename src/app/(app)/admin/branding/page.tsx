import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { tenantLogoUrl } from "@/components/avatar";
import { BrandingForm } from "../forms";
import { db } from "@/lib/db";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requirePermission } from "@/lib/tenant";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("adm1.home.branding") };
}

export default async function BrandingPage() {
  const ctx = await requirePermission("tenant.manage");
  const locale = await getRequestLocale();
  const t = getT(locale);
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: ctx.tenant.id } });
  return (
    <div>
      <PageHeader title={t("adm1.home.branding")} subtitle={t("club.hub.brandingHint")} back={{ href: "/admin", label: t("adm1.home.title") }} />
      <BrandingForm locale={locale} tenantName={tenant.name} logoUrl={tenantLogoUrl(tenant)} brandColor={tenant.brandColor} brandColor2={tenant.brandColor2} />
    </div>
  );
}
