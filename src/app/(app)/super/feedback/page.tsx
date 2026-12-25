import type { Metadata } from "next";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { Badge, Card, EmptyState, LinkTabs, PageHeader } from "@/components/ui";
import { ShowMore } from "@/components/show-more";
import { db } from "@/lib/db";
import { formatDateTime, getRequestLocale, getT } from "@/lib/i18n";
import { requireSuperAdmin } from "@/lib/tenant";
import { FeedbackReply } from "./reply";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.feedback.inbox") };
}

const PAGE = 30;

/** Meldungen der Mitglieder an den Betreiber: lesen, beantworten, erledigen. */
export default async function FeedbackInboxPage({ searchParams }: { searchParams: Promise<{ tab?: string; show?: string }> }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const locale = await getRequestLocale();
  const t = getT(locale);
  const tab = sp.tab === "done" ? "done" : "open";
  const limit = Math.min(500, Math.max(PAGE, Number.parseInt(sp.show ?? "", 10) || PAGE));
  const status = tab === "done" ? "DONE" : "OPEN";
  const [rows, open, total] = await Promise.all([
    db.feedback.findMany({
      where: { status }, orderBy: { createdAt: tab === "done" ? "desc" : "asc" }, take: limit,
      include: { tenant: { select: { name: true } }, user: { select: { name: true, deletedAt: true } } },
    }),
    db.feedback.count({ where: { status: "OPEN" } }),
    db.feedback.count({ where: { status } }),
  ]);
  const codes = rows.map((r) => r.errorCode).filter((c): c is string => !!c);
  const errors = codes.length ? await db.appError.findMany({ where: { digest: { in: codes } }, select: { digest: true, name: true, message: true } }) : [];
  const byDigest = new Map(errors.map((e) => [e.digest, e]));
  return (
    <div>
      <PageHeader title={t("club.feedback.inbox")} subtitle={t("club.feedback.inboxSub")} back={{ href: "/super", label: t("adm2.super.title") }} />
      <LinkTabs className="mb-4" active={tab} label={t("club.feedback.inbox")} items={[
        { value: "open", href: "/super/feedback", label: t("club.feedback.tab.open"), count: open || undefined },
        { value: "done", href: "/super/feedback?tab=done", label: t("club.feedback.tab.done") },
      ]} />
      {rows.length ? (
        <div className="space-y-3">
          {rows.map((f) => {
            const err = f.errorCode ? byDigest.get(f.errorCode) : null;
            return (
              <Card key={f.id} className="p-4">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
                  <Badge tone={f.kind === "PROBLEM" ? "warn" : "neutral"}>{t(`club.feedback.kind.${f.kind}`)}</Badge>
                  <span>{[f.user?.name, f.tenant?.name, formatDateTime(f.createdAt, locale)].filter(Boolean).join(" · ")}</span>
                </p>
                <p className="mt-2 whitespace-pre-line break-words text-[15px]">{f.message}</p>
                <p className="mt-2 break-words text-xs text-ink-3">{[f.path, f.device].filter(Boolean).join(" · ")}</p>
                {f.errorCode ? (
                  <p className="mt-1 break-words text-xs text-ink-3">
                    {t("shell.error.code")} <span className="font-mono">{f.errorCode}</span>
                    {err ? <> · <Link href="/super/errors" className="underline underline-offset-2">{err.name}: {err.message.slice(0, 160)}</Link></> : null}
                  </p>
                ) : null}
                <FeedbackReply id={f.id} reply={f.reply} done={f.status === "DONE"} canReply={!!f.user && !f.user.deletedAt} />
              </Card>
            );
          })}
          {total > rows.length ? <ShowMore href={`/super/feedback?${new URLSearchParams({ ...(tab === "done" ? { tab } : {}), show: String(limit + PAGE) })}`} remaining={total - rows.length} locale={locale} /> : null}
        </div>
      ) : <EmptyState icon={<Inbox className="h-5 w-5" />} title={t(tab === "open" ? "club.feedback.empty" : "club.feedback.emptyDone")} text={t("club.feedback.emptyText")} />}
    </div>
  );
}
