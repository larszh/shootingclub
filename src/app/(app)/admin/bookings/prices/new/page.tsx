import { requirePermission } from "@/lib/tenant";
import { PageHeader } from "@/components/ui";
import { getBookingSettings, listResources } from "@/modules/bookings/queries";
import { PriceRuleForm } from "@/modules/bookings/ui/price-rule-form";
import { getRequestLocale, getT } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: getT(await getRequestLocale())("bookings.rules.newTitle") };
}

export default async function NewPriceRulePage() {
  const ctx = await requirePermission("tenant.manage");
  const t = getT(await getRequestLocale());
  const [settings, resources] = await Promise.all([getBookingSettings(ctx.tenant.id), listResources(ctx.tenant.id, { includeInactive: true })]);
  return (
    <div>
      <PageHeader title={t("bookings.rules.newTitle")} back={{ href: "/admin/bookings/prices", label: t("bookings.rules.tab") }} />
      <PriceRuleForm rule={null} resources={resources.map((r) => ({ id: r.id, name: r.name }))} currency={settings.currency} />
    </div>
  );
}
