import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, CalendarDays, CalendarPlus, ChevronRight, Plus, Settings } from "lucide-react";
import { requireModule } from "@/lib/tenant";
import { cn } from "@/lib/utils";
import { ShowMore } from "@/components/show-more";
import { showLimit, showMoreHref } from "@/lib/show-more";
import { Alert, EmptyState, LinkButton, PageHeader, SectionTitle } from "@/components/ui";
import { eventDescriptions, getBaseUrl, getCalendarTokens, listCurrentAnnouncements, listEvents, tenantFeedPath, userFeedPath, type EventListItem } from "@/modules/events/queries";
import { EVENT_KINDS, isEventKind, monthKey } from "@/modules/events/types";
import { getRequestLocale, getT, getTenantLocale, type Locale } from "@/lib/i18n";
import { displayContent } from "@/modules/ai/content/service";
import { TranslationSwitchButton, TranslationToggle } from "@/modules/ai/content/ui/translation-toggle";
import { kindLabel, monthLabelL } from "@/modules/events/ui/i18n";
import { EventCard } from "@/modules/events/ui/event-card";
import { AnnouncementCard } from "@/modules/events/ui/announcement-card";
import { CalendarSubscribe } from "@/modules/events/ui/calendar-subscribe";
import { KindIcon } from "@/modules/events/ui/bits";
import { tPlural } from "@/modules/billing/ui/i18n";
import { openPollsToAnswer } from "@/modules/polls/queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("money.events.title") };
}

type SearchParams = Promise<{ tab?: string; kind?: string; denied?: string; show?: string }>;

const STEP = 30;

function groupByMonth(events: EventListItem[], locale: Locale) {
  const groups: Array<{ key: string; label: string; items: EventListItem[] }> = [];
  for (const e of events) {
    const key = monthKey(e.startsAt);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      g = { key, label: monthLabelL(e.startsAt, locale), items: [] };
      groups.push(g);
    }
    g.items.push(e);
  }
  return groups;
}

export default async function EventsPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireModule("events");
  const sp = await searchParams;
  const tab = sp.tab === "past" ? "past" : "upcoming";
  const kind = isEventKind(sp.kind) ? sp.kind : null;
  const canManage = ctx.can("events.manage");
  const canAnnounce = ctx.can("announcements.manage");
  const locale = await getRequestLocale();
  const t = getT(locale);

  const show = showLimit(sp.show, STEP, 500);
  const [allEvents, announcements, tokens, base, sourceLocale, openPolls] = await Promise.all([
    listEvents(ctx, { tab, kind, limit: tab === "past" ? show + 1 : 500 }),
    tab === "upcoming" ? listCurrentAnnouncements(ctx.tenant.id, 10) : Promise.resolve([]),
    getCalendarTokens(ctx),
    getBaseUrl(),
    getTenantLocale(ctx.tenant.id),
    openPollsToAnswer(ctx, 20),
  ]);
  const rawEvents = allEvents.slice(0, show);
  // Titel und Mitteilungen in der Sprache des Mitglieds, wenn aktuell übersetzt (sonst Original).
  // Titel nur übersetzt, wenn der ganze Anlass (auch die Beschreibung) aktuell übersetzt ist – wie in der Einzelansicht.
  const descriptions = locale === sourceLocale ? new Map<string, string | null>() : await eventDescriptions(ctx.tenant.id, rawEvents.map((e) => e.id));
  const [eventTitles, newsShown] = await Promise.all([
    displayContent(ctx.tenant.id, "event", rawEvents.map((e) => ({ id: e.id, sources: { title: e.title, description: descriptions.get(e.id) ?? null } })), locale),
    displayContent(ctx.tenant.id, "announcement", announcements.map((a) => ({ id: a.id, sources: { title: a.title, body: a.body } })), locale),
  ]);
  const events = rawEvents.map((e) => {
    const d = eventTitles.get(e.id);
    return d?.translated && d.fields.title ? { ...e, title: d.fields.title } : e;
  });
  const groups = groupByMonth(events, locale);
  const href = (t: string, k: string | null) => {
    const q = new URLSearchParams();
    if (t === "past") q.set("tab", "past");
    if (k) q.set("kind", k);
    const s = q.toString();
    return s ? `/events?${s}` : "/events";
  };
  const openCount = allEvents.filter((e) => e.rsvpOpen && !e.myStatus).length;

  return (
    <div>
      <PageHeader
        title={t("money.events.title")}
        subtitle={ctx.tenant.name}
        action={canManage || canAnnounce ? (
          <div className="flex gap-2">
            {canManage ? <LinkButton href="/admin/events/new" size="sm" aria-label={t("money.events.new")}><Plus className="h-4 w-4" /><span className="hidden sm:inline">{t("money.events.new")}</span></LinkButton> : null}
            <LinkButton href={canManage ? "/admin/events" : "/admin/events/announcements"} variant="secondary" size="sm" aria-label={t("money.common.manage")}><Settings className="h-4 w-4" /><span className="hidden sm:inline">{t("money.common.manage")}</span></LinkButton>
          </div>
        ) : null}
      />

      {sp.denied ? <div className="mb-4"><Alert>{t("money.err.noPermission")}</Alert></div> : null}

      <Link href="/events/polls" className="press mb-4 flex min-h-12 items-center gap-3 rounded-control border border-line bg-surface px-3.5 py-2.5 hover:border-ink/30">
        <BarChart3 className="h-5 w-5 shrink-0 text-ink-3" aria-hidden />
        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="text-sm font-medium">{t("club.poll.title")}</span>
          {openPolls.length ? <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">{tPlural(t, "club.poll.waiting", openPolls.length)}</span> : null}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />
      </Link>

      {announcements.length ? (
        <>
          <SectionTitle action={canAnnounce ? <Link href="/admin/events/announcements/new" className="text-xs text-ink-3 hover:text-ink">{t("money.news.addNew")}</Link> : null}>{t("money.news.title")}</SectionTitle>
          <div className="stagger mb-6 space-y-2.5">
            {announcements.map((a) => {
              const d = newsShown.get(a.id);
              if (!d?.translated) return <AnnouncementCard key={a.id} a={a} locale={locale} />;
              const switchBtn = <TranslationSwitchButton locale={locale} sourceLocale={sourceLocale} reviewed={d.reviewed} />;
              return (
                <TranslationToggle
                  key={a.id}
                  translated={<AnnouncementCard a={{ ...a, title: d.fields.title ?? a.title, body: d.fields.body ?? a.body }} locale={locale}>{switchBtn}</AnnouncementCard>}
                  original={<AnnouncementCard a={a} locale={locale}>{switchBtn}</AnnouncementCard>}
                />
              );
            })}
          </div>
        </>
      ) : null}

      <div className="mb-3 grid grid-cols-2 gap-1 rounded-control bg-surface-2 p-1" role="group" aria-label={t("money.events.period")}>
        {(["upcoming", "past"] as const).map((tab_) => (
          <Link key={tab_} href={href(tab_, kind)} aria-current={tab === tab_ ? "page" : undefined} scroll={false}
            className={cn("press flex h-11 items-center justify-center rounded-[0.6rem] text-sm font-medium", tab === tab_ ? "bg-surface text-ink shadow-sm" : "text-ink-3")}>
            {tab_ === "upcoming" ? t("money.events.tab.upcoming") : t("money.events.tab.past")}
          </Link>
        ))}
      </div>

      <div className="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" aria-label={t("money.events.filterKind")}>
        <Link href={href(tab, null)} scroll={false} aria-current={!kind ? "true" : undefined}
          className={cn("press h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium leading-[2.1rem]", !kind ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink-2")}>{t("money.payments.all")}</Link>
        {EVENT_KINDS.map((k) => (
          <Link key={k} href={href(tab, k)} scroll={false} aria-current={kind === k ? "true" : undefined}
            className={cn("press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium", kind === k ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink-2")}>
            <KindIcon kind={k} className="h-3.5 w-3.5" /> {kindLabel(k, locale, true)}
          </Link>
        ))}
      </div>

      {tab === "upcoming" && openCount > 0 ? (
        <p className="animate-fade mb-3 rounded-control bg-accent-soft px-3.5 py-2.5 text-sm text-accent">
          {tPlural(t, "money.events.missingAnswer", openCount)}
        </p>
      ) : null}

      {groups.length ? (
        groups.map((g) => (
          <section key={g.key} className="mb-5">
            <SectionTitle>{g.label}</SectionTitle>
            <div className="stagger space-y-2.5">{g.items.map((e) => <EventCard key={e.id} e={e} locale={locale} />)}</div>
          </section>
        ))
      ) : (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title={tab === "upcoming" ? (kind ? t("money.events.empty.kind", { kind: kindLabel(kind, locale, true) }) : t("money.events.empty.none")) : t("money.events.empty.past")}
          text={tab === "upcoming" ? (canManage ? t("money.events.empty.manage") : t("money.events.empty.member")) : undefined}
          action={tab === "upcoming" && canManage ? <LinkButton href="/admin/events/new" size="sm"><Plus className="h-4 w-4" /> {t("money.events.create")}</LinkButton> : null}
        />
      )}

      {allEvents.length > show ? <ShowMore href={showMoreHref("/events", { tab: tab === "past" ? "past" : null, kind }, show + STEP)} remaining={tab === "past" ? undefined : allEvents.length - show} locale={locale} /> : null}

      <details className="group mt-8">
        <summary className="press flex cursor-pointer list-none items-center gap-2 rounded-control px-1 py-2 text-sm font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
          <CalendarPlus className="h-4 w-4" /> {t("money.cal.subscribe")}
          <span className="ml-auto text-ink-3 transition-transform group-open:rotate-90">›</span>
        </summary>
        <div className="mt-2">
          <CalendarSubscribe
            tenantName={ctx.tenant.name}
            tenantFeedUrl={tokens.tenantToken ? base + tenantFeedPath(tokens.tenantToken) : null}
            userFeedUrl={tokens.userToken ? base + userFeedPath(tokens.userToken) : null}
            locale={locale}
          />
        </div>
      </details>
    </div>
  );
}
