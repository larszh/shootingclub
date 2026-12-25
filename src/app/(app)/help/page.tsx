import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, MessageSquareWarning, Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { getAppContext } from "@/lib/tenant";
import { Alert, Badge, Card, PageHeader } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import { aiAvailability } from "@/lib/ai";
import { HelpAssistantPanel } from "@/components/ai/help-panel";
import { chatStorageKey, HELP_CHAT_STORAGE_KEY } from "@/modules/ai/help/history";
import { helpSuggestionKeys } from "@/modules/ai/help/suggestions";
import { feedbackHref } from "@/modules/feedback/types";
import { Faq } from "./faq";
import { visibleFaq } from "./faq-access";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("shell.common.help") };
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

/** Zustand des Hilfe-Assistenten für diese Person. */
async function assistantState(ctx: Awaited<ReturnType<typeof getAppContext>>): Promise<"on" | "limit" | "setup" | "off"> {
  if (!ctx.tenant) return "off";
  try {
    const avail = await aiAvailability(ctx, "help");
    if (avail.ok) return ctx.can("ai.use") ? "on" : "off";
    if (avail.reason === "limitReached") return "limit";
    // Admins mit KI-Rechten bekommen einen Hinweis zum Einrichten (ausser die Plattform erlaubt es nicht).
    if (avail.reason !== "noAccess" && avail.reason !== "clubsNotAllowed" && ctx.can("ai.manage")) return "setup";
    return "off";
  } catch {
    return "off";
  }
}

export default async function HelpPage() {
  const ctx = await getAppContext();
  const locale = await getRequestLocale();
  const t = getT(locale);
  const isAdmin = ctx.tenant ? ctx.can("tenant.manage") : ctx.user.isSuperAdmin;
  const entries = visibleFaq({ isAdmin, can: ctx.can }, locale);
  const showAudienceFilter = entries.some((e) => e.audience === "admin");
  const [assistant, unread] = await Promise.all([
    assistantState(ctx),
    // Antwort der letzten Tage: Hinweis, damit sie niemand verpasst
    db.feedback.count({ where: { userId: ctx.user.id, repliedAt: { gte: daysAgo(7) } } }),
  ]);

  return (
    <div>
      <PageHeader title={t("shell.common.help")} subtitle={t("shell.help.subtitle")} back={{ href: "/me", label: t("shell.nav.more") }} />
      {assistant === "on" ? <HelpAssistantPanel suggestions={helpSuggestionKeys(ctx).map((k) => t(k))} storageKey={chatStorageKey(HELP_CHAT_STORAGE_KEY, ctx.user.id, ctx.tenant?.id)} /> : null}
      {assistant === "limit" ? <Alert tone="info" className="mb-4">{t("aihelp.unavailable.limitReached")}</Alert> : null}
      {assistant === "setup" ? (
        <Alert tone="info" className="mb-4" icon={<Sparkles className="h-4 w-4" aria-hidden />} title={t("aihelp.setup.title")}>
          {t("aihelp.setup.text")}{" "}
          <Link href="/admin/ai" className="font-medium underline underline-offset-2">{t("aihelp.setup.link")}</Link>
        </Alert>
      ) : null}
      <Faq entries={entries} isAdmin={showAudienceFilter} />
      <Card className="mt-8 overflow-hidden">
        <Link href={feedbackHref()} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
          <MessageSquareWarning className="h-5 w-5 shrink-0 text-ink-2" aria-hidden />
          <span className="min-w-0 flex-1"><span className="block font-medium">{t("club.feedback.title")}</span><span className="block text-xs text-ink-3">{t("club.feedback.hint")}</span></span>
          {unread ? <Badge tone="accent">{t("club.feedback.answered")}</Badge> : null}
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />
        </Link>
      </Card>
      <p className="mt-6 text-center text-sm text-ink-3">
        {ctx.tenant ? t("shell.help.askAdminOf", { club: ctx.tenant.name }) : t("shell.help.askAdmin")}
      </p>
    </div>
  );
}
