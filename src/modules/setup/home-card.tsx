import { Card, ChecklistItem, LinkButton, ProgressBar } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import type { ActiveTenant, AppContext } from "@/lib/tenant";
import { SetupHideButton } from "./hide-button";
import { loadSetupForHome } from "./queries";
import { setupProgress } from "./steps";

/** Startseite, nur Admins: Fortschritt und die nächsten drei Schritte. Weg, sobald alles erledigt oder ausgeblendet ist. */
export async function SetupHomeCard({ ctx }: { ctx: AppContext & { tenant: ActiveTenant } }) {
  if (!ctx.can("tenant.manage")) return null;
  const steps = await loadSetupForHome(ctx);
  if (!steps) return null;
  const p = setupProgress(steps);
  if (p.complete) return null;
  const t = getT(await getRequestLocale());
  return (
    <Card className="animate-rise mb-5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">{t("shell.home.setup.heading", { club: ctx.tenant.name })}</h2>
            <p className="text-sm text-ink-3">{t("club.setup.nextSteps")}</p>
          </div>
          <span className="shrink-0 text-sm font-semibold tabular-nums text-ink-2">{p.done}/{p.total}</span>
        </div>
        <ProgressBar className="mt-3" value={p.done} max={p.total} label={t("shell.home.setup.progress")} tone="ok" size="sm" />
        <ul className="-mx-2 mt-2">
          {p.next.slice(0, 3).map((s) => <ChecklistItem key={s.key} done={false} href={s.href} title={t(`club.setup.${s.key}.title`)} text={t(`club.setup.${s.key}.text`)} statusLabel={t("club.setup.open")} />)}
        </ul>
        <div className="mt-2 flex flex-wrap gap-2">
          <LinkButton href="/admin/setup" variant="secondary">{t("club.setup.all")}</LinkButton>
          <LinkButton href="/admin/modules" variant="secondary">{t("club.hub.chooseModules")}</LinkButton>
          <SetupHideButton hidden={false} />
        </div>
    </Card>
  );
}
