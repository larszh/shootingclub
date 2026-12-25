import type { Metadata } from "next";
import { Bug, Check, ChevronDown } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { formatDateTime, getRequestLocale, getT } from "@/lib/i18n";
import { requireSuperAdmin } from "@/lib/tenant";
import { ResolveButton } from "./resolve";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.errors.title") };
}

/** Fehler im Betrieb, gleiche zusammengefasst, neueste zuerst. */
export default async function ErrorsPage() {
  await requireSuperAdmin();
  const locale = await getRequestLocale();
  const t = getT(locale);
  const rows = await db.appError.findMany({ where: { resolvedAt: null }, orderBy: { lastAt: "desc" }, take: 100 });
  return (
    <div>
      <PageHeader title={t("club.errors.title")} subtitle={t("club.errors.subtitle")} back={{ href: "/super", label: t("adm2.super.title") }} />
      {rows.length ? (
        <Card className="divide-y divide-line overflow-hidden">
          {rows.map((e) => (
            <div key={e.id} className="px-4 py-3">
              <p className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
                <Badge tone={e.source === "SERVER" ? "danger" : "warn"}>{t(`club.errors.source.${e.source}`)}</Badge>
                <span className="tabular-nums">{t(`club.errors.count.${e.count === 1 ? "one" : "other"}`, { n: e.count })}</span>
                <span>{t("club.errors.last", { date: formatDateTime(e.lastAt, locale) })}</span>
              </p>
              <p className="mt-1.5 break-words text-[15px] font-medium">{e.name}: {e.message}</p>
              <p className="mt-0.5 break-words font-mono text-xs text-ink-3">{[e.route, e.digest].filter(Boolean).join(" · ")}</p>
              {e.stack ? (
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 text-sm text-ink-2">{t("club.errors.details")} <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden /></summary>
                  <pre className="overflow-x-auto rounded-control bg-surface-2 p-3 text-xs">{e.stack}</pre>
                </details>
              ) : null}
              <ResolveButton id={e.id}><Check className="h-4 w-4" aria-hidden /> {t("club.errors.resolve")}</ResolveButton>
            </div>
          ))}
        </Card>
      ) : <EmptyState icon={<Bug className="h-5 w-5" />} title={t("club.errors.empty")} text={t("club.errors.emptyText")} />}
      <p className="mt-3 px-1 text-xs text-ink-3">{t("club.errors.privacy")}</p>
    </div>
  );
}
