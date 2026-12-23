import { Plus, Tag } from "lucide-react";
import { requirePermission } from "@/lib/tenant";
import { db } from "@/lib/db";
import { EmptyState, LinkButton, PageHeader, SectionTitle } from "@/components/ui";
import { AdminBookingTabs } from "@/modules/bookings/ui/admin-tabs";
import { PriceRuleList } from "@/modules/bookings/ui/price-rule-list";
import { PriceTester } from "@/modules/bookings/ui/price-tester";
import { describeRule } from "@/modules/bookings/price-rules";
import { listPriceRules } from "@/modules/bookings/price-rule-queries";
import { getBookingSettings, listResources } from "@/modules/bookings/queries";
import { todayZurich } from "@/lib/time";
import { getRequestLocale, getT } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: getT(await getRequestLocale())("bookings.rules.tab") };
}

export default async function PriceRulesPage() {
  const ctx = await requirePermission("tenant.manage");
  const locale = await getRequestLocale();
  const t = getT(locale);
  const [rules, settings, resources, partners] = await Promise.all([
    listPriceRules(ctx.tenant.id), getBookingSettings(ctx.tenant.id), listResources(ctx.tenant.id, { includeInactive: true }),
    db.tenant.findMany({ where: { deletedAt: null, sharedResources: { some: { resource: { tenantId: ctx.tenant.id } } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const names = new Map(resources.map((r) => [r.id, r.name]));
  const bookable = resources.filter((r) => r.isActive);
  return (
    <div>
      <PageHeader title={t("bookings.rules.tab")} subtitle={t("bookings.rules.subtitle")} back={{ href: "/admin/bookings", label: t("adm1.bk.title") }}
        action={<LinkButton href="/admin/bookings/prices/new" size="sm"><Plus className="h-4 w-4" /> {t("bookings.rules.new")}</LinkButton>} />
      <AdminBookingTabs />
      {rules.length ? (
        <>
          <p className="mb-3 text-sm text-ink-3">{t("bookings.rules.intro")}</p>
          <PriceRuleList rules={rules.map((r) => ({ id: r.id, name: r.name, isActive: r.isActive, description: describeRule(r, { t, locale, currency: settings.currency, resourceName: r.resourceId ? names.get(r.resourceId) ?? null : null }) }))} />
          <p className="mt-2 text-xs text-ink-3">{t("bookings.rules.existing")}</p>
        </>
      ) : (
        <EmptyState icon={<Tag className="h-5 w-5" />} title={t("bookings.rules.emptyTitle")} text={t("bookings.rules.emptyText")}
          action={<LinkButton href="/admin/bookings/prices/new" size="sm">{t("bookings.rules.new")}</LinkButton>} />
      )}

      {bookable.length ? (
        <>
          <SectionTitle>{t("bookings.rules.test.title")}</SectionTitle>
          <PriceTester
            resources={bookable.map((r) => ({ id: r.id, name: r.name, capacity: r.capacity, maxPersons: r.maxPersons, durationOptions: r.durationOptions }))}
            partners={partners}
            settings={{ durationOptions: settings.durationOptions, maxPersons: settings.maxPersons, flatExclusive: settings.flatExclusive, capacityPerPerson: settings.capacityPerPerson }}
            today={todayZurich()}
          />
        </>
      ) : null}
    </div>
  );
}
