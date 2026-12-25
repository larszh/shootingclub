import { requireBillingAdmin } from "@/modules/billing/guard";
import { PageHeader, SectionTitle } from "@/components/ui";
import { AdminBillingTabs } from "@/modules/billing/ui/admin-tabs";
import { listCategories } from "@/modules/billing/queries";
import { getBillingProfile, getFeeRules } from "@/modules/billing/profile";
import { FeeRulesForm } from "@/modules/billing/ui/fee-rules-form";
import { CategoryManager } from "@/modules/billing/ui/category-form";
import { getRequestLocale, getT } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: getT(await getRequestLocale())("adm1.members.feeCategory") };
}

export default async function CategoriesPage() {
  const ctx = await requireBillingAdmin();
  const t = getT(await getRequestLocale());
  const [categories, profile, rules] = await Promise.all([listCategories(ctx.tenant.id, { includeInactive: true }), getBillingProfile(ctx.tenant.id), getFeeRules(ctx.tenant.id)]);
  return (
    <div>
      <PageHeader title={t("adm1.bill.tab.categories")} subtitle={t("adm1.bill.categoriesSubtitle")} back={{ href: "/admin/billing", label: t("adm1.module.billing.name") }} />
      <AdminBillingTabs />
      <CategoryManager categories={categories} currency={profile.currency} />
      <SectionTitle>{t("club.fee.rules")}</SectionTitle>
      <FeeRulesForm rules={rules} currency={profile.currency} />
    </div>
  );
}
