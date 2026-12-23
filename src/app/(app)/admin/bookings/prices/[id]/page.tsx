import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/tenant";
import { PageHeader } from "@/components/ui";
import { getBookingSettings, listResources } from "@/modules/bookings/queries";
import { getPriceRule } from "@/modules/bookings/price-rule-queries";
import { PriceRuleForm } from "@/modules/bookings/ui/price-rule-form";
import { getRequestLocale, getT } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: getT(await getRequestLocale())("bookings.rules.editTitle") };
}

export default async function EditPriceRulePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePermission("tenant.manage");
  const { id } = await params;
  const t = getT(await getRequestLocale());
  const [rule, settings, resources] = await Promise.all([getPriceRule(ctx.tenant.id, id), getBookingSettings(ctx.tenant.id), listResources(ctx.tenant.id, { includeInactive: true })]);
  if (!rule) notFound();
  return (
    <div>
      <PageHeader title={rule.name} subtitle={t("bookings.rules.editTitle")} back={{ href: "/admin/bookings/prices", label: t("bookings.rules.tab") }} />
      <PriceRuleForm rule={rule} resources={resources.map((r) => ({ id: r.id, name: r.name }))} currency={settings.currency} />
    </div>
  );
}
