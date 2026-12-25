import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { TenantSettingsForm } from "../forms";
import { db } from "@/lib/db";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requirePermission } from "@/lib/tenant";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("adm1.home.masterData") };
}

export default async function ClubDataPage() {
  const ctx = await requirePermission("tenant.manage");
  const locale = await getRequestLocale();
  const t = getT(locale);
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: ctx.tenant.id } });
  return (
    <div>
      <PageHeader title={t("adm1.home.masterData")} subtitle={t("club.hub.clubHint")} back={{ href: "/admin", label: t("adm1.home.title") }} />
      <TenantSettingsForm locale={locale} tenant={{ name: tenant.name, kind: tenant.kind, city: tenant.city, canton: tenant.canton, description: tenant.description, website: tenant.website, defaultLocale: tenant.defaultLocale, replyToEmail: tenant.replyToEmail }} />
    </div>
  );
}
