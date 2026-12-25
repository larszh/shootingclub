import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { Card, SectionTitle } from "@/components/ui";
import { ModuleToggle } from "../forms";
import { MODULES, MODULE_GROUPS } from "@/lib/modules";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requirePermission } from "@/lib/tenant";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("adm1.home.modules") };
}

export default async function ModulesPage() {
  const ctx = await requirePermission("tenant.manage");
  const locale = await getRequestLocale();
  const t = getT(locale);
  return (
    <div>
      <PageHeader title={t("adm1.home.modules")} subtitle={t("club.hub.modulesSub")} back={{ href: "/admin", label: t("adm1.home.title") }} />
      {MODULE_GROUPS.map((g) => (
        <section key={g.key} className="mt-6 first-of-type:mt-0">
          <SectionTitle>{t(`club.hub.modules.${g.key}`)}</SectionTitle>
          <Card className="animate-rise divide-y divide-line overflow-hidden">
            {MODULES.filter((m) => g.modules.includes(m.key)).map((m) => (
              <ModuleToggle key={m.key} locale={locale} moduleKey={m.key} name={t(`adm1.module.${m.key}.name`)} description={t(`adm1.module.${m.key}.desc`)} enabled={ctx.hasModule(m.key)} planned={m.status === "planned"} />
            ))}
          </Card>
        </section>
      ))}
    </div>
  );
}
