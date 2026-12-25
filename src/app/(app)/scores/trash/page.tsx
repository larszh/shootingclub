import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import { requireModule } from "@/lib/tenant";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { formatDate, formatDateTime, getRequestLocale, getT } from "@/lib/i18n";
import { listTrash } from "@/modules/scores/trash";
import { TrashButtons } from "@/modules/scores/ui/trash-buttons";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.trash.title") };
}

/** Gelöschte Durchgänge: eigene für alle, sämtliche für Verantwortliche (match.delete). */
export default async function TrashPage() {
  const ctx = await requireModule("scores");
  const locale = await getRequestLocale();
  const t = getT(locale);
  const items = await listTrash(ctx);
  return (
    <div>
      <PageHeader title={t("club.trash.title")} subtitle={t("club.trash.sub")} back={{ href: "/scores/matches", label: t("shooting.common.matches") }} />
      {items.length ? (
        <ul className="stagger space-y-2.5">
          {items.map((i) => (
            <li key={i.id}>
              <Card className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold">{i.title}</h2>
                    <p className="text-sm text-ink-2">
                      {[i.title === i.programName ? null : i.programName, formatDate(i.date, locale), t(`club.trash.shooters.${i.shooters === 1 ? "one" : "other"}`, { n: i.shooters })].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-ink-3">{t(`club.trash.left.${i.daysLeft === 1 ? "one" : "other"}`, { n: i.daysLeft })}</span>
                </div>
                <p className="mt-1 text-xs text-ink-3">{t("club.trash.deleted", { date: formatDateTime(i.deletedAt, locale), name: i.deletedByName ?? "–" })}</p>
                <TrashButtons id={i.id} title={i.title} />
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<Trash2 className="h-5 w-5" />} title={t("club.trash.empty")} text={t("club.trash.emptyText")} />
      )}
    </div>
  );
}
