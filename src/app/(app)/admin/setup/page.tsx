import type { Metadata } from "next";
import { Card, ChecklistItem, LinkButton, PageHeader, ProgressBar, SectionTitle } from "@/components/ui";
import { db } from "@/lib/db";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requirePermission } from "@/lib/tenant";
import { SetupHideButton } from "@/modules/setup/hide-button";
import { loadSetupSteps } from "@/modules/setup/queries";
import { setupProgress } from "@/modules/setup/steps";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.setup.title") };
}

export default async function SetupPage() {
  const ctx = await requirePermission("tenant.manage");
  const [steps, tenant, locale] = await Promise.all([loadSetupSteps(ctx), db.tenant.findUniqueOrThrow({ where: { id: ctx.tenant.id }, select: { setupDismissedAt: true } }), getRequestLocale()]);
  const t = getT(locale);
  const p = setupProgress(steps);
  const moduleNote = (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="min-w-0 flex-1 basis-60 text-sm text-ink-3">{t("club.setup.moduleNote")}</p>
      <LinkButton href="/admin/modules" variant="secondary">{t("club.hub.chooseModules")}</LinkButton>
    </div>
  );
  return (
    <div>
      <PageHeader title={t("club.setup.title")} subtitle={t("club.setup.sub")} back={{ href: "/admin", label: t("adm1.home.title") }} />
      <Card className="p-4">
        <p className="font-medium">{p.complete ? t("club.setup.complete") : t("club.setup.count", { done: p.done, total: p.total })}</p>
        <ProgressBar className="mt-3" value={p.done} max={p.total} label={t("shell.home.setup.progress")} tone="ok" size="sm" />
      </Card>
      {(["basics", "modules", "extra"] as const).map((g) => {
        const list = steps.filter((s) => s.group === g);
        return list.length ? (
          <section key={g} className="mt-6">
            <SectionTitle>{t(`club.setup.group.${g}`)}</SectionTitle>
            <Card className="p-2"><ul>{list.map((s) => <ChecklistItem key={s.key} done={s.done} href={s.href} title={t(`club.setup.${s.key}.title`)} text={t(`club.setup.${s.key}.text`)} statusLabel={t(s.done ? "club.setup.done" : "club.setup.open")} />)}</ul></Card>
            {g === "modules" ? moduleNote : null}
          </section>
        ) : g === "modules" ? <div key={g}>{moduleNote}</div> : null;
      })}
      <SetupHideButton hidden={!!tenant.setupDismissedAt} className="mt-2" />
    </div>
  );
}
