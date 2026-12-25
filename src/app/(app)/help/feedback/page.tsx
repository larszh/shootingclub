import type { Metadata } from "next";
import { MessageSquareText } from "lucide-react";
import { Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { db } from "@/lib/db";
import { safeRoute } from "@/lib/errors/sanitize";
import { formatDate, getRequestLocale, getT } from "@/lib/i18n";
import { getAppContext } from "@/lib/tenant";
import { FeedbackForm } from "./form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.feedback.title") };
}

/** Problem melden, Idee oder Frage an den Betreiber, dazu die eigenen Meldungen mit Antworten. */
export default async function FeedbackPage({ searchParams }: { searchParams: Promise<{ from?: string | string[]; code?: string | string[] }> }) {
  const ctx = await getAppContext();
  const sp = await searchParams;
  const locale = await getRequestLocale();
  const t = getT(locale);
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const mine = await db.feedback.findMany({ where: { userId: ctx.user.id }, orderBy: { createdAt: "desc" }, take: 30 });
  return (
    <div>
      <PageHeader title={t("club.feedback.title")} subtitle={t("club.feedback.subtitle")} back={{ href: "/help", label: t("shell.common.help") }} />
      <FeedbackForm from={safeRoute(one(sp.from)) ?? ""} code={/^[\w@;:.-]{1,100}$/.test(one(sp.code)) ? one(sp.code) : ""} />
      {mine.length ? (
        <>
          <SectionTitle>{t("club.feedback.mine")}</SectionTitle>
          <Card className="divide-y divide-line overflow-hidden">
            {mine.map((f) => (
              <article key={f.id} className="px-4 py-3">
                <p className="flex flex-wrap items-center gap-2 text-xs text-ink-3"><Badge>{t(`club.feedback.kind.${f.kind}`)}</Badge>{formatDate(f.createdAt, locale)}</p>
                <p className="mt-1.5 whitespace-pre-line break-words text-[15px]">{f.message}</p>
                {f.reply ? (
                  <div className="mt-2 rounded-control bg-surface-2 px-3 py-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-ink-3"><MessageSquareText className="h-3.5 w-3.5" aria-hidden /> {t("club.feedback.replyFrom")}{f.repliedAt ? ` · ${formatDate(f.repliedAt, locale)}` : ""}</p>
                    <p className="mt-1 whitespace-pre-line break-words text-[15px]">{f.reply}</p>
                  </div>
                ) : null}
              </article>
            ))}
          </Card>
        </>
      ) : null}
    </div>
  );
}
