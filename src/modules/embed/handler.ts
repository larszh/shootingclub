import "server-only";
import { NextResponse } from "next/server";
import { getT, type Locale } from "@/lib/i18n/core";
import { getBaseUrl } from "@/modules/events/queries";
import { parsePeriod } from "@/modules/scores/analytics";
import { EVENT_KINDS } from "@/modules/events/types";
import { kindLabel } from "@/modules/events/ui/i18n";
import { parseKindFilter } from "./icalendar";
import { parseLang, parseLimit, parseTheme, WIDGETS, type EmbedTheme, type WidgetKey } from "./logic";
import { verifyEmbed } from "./signing";
import { renderCalendarBody, renderMessagePage, renderRankingBody, renderShell, renderTimesBody } from "./render";
import { embedLogoUrl, findEmbedTenant, isModuleOn, loadCalendar, loadChampionshipRanking, loadProgramRanking, loadTimes } from "./service";

/** Antwort eines Widgets: öffentlich, kurz cachebar, nicht indexieren, keine Cookies. */
function html(body: string, status = 200) {
  return new NextResponse(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": status === 200 ? "public, max-age=300" : "public, max-age=60",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function message(status: number, title: string, text: string, theme: EmbedTheme, appUrl: string, locale: Locale) {
  return html(renderMessagePage(title, text, theme, appUrl, locale), status);
}

/**
 * Gemeinsamer Einstieg für /embed/<token>/<widget>. Token muss gültig sein (Verein nicht gelöscht),
 * das Modul aktiv; Rangliste und Meisterschaft zusätzlich mit gültiger Signatur (?sig=).
 * Sprache: ?lang=de|fr|it|en, sonst die Sprache des Vereins (nicht Teil der Signatur).
 */
export async function handleEmbed(req: Request, rawToken: string, widget: WidgetKey) {
  const url = new URL(req.url);
  const sp = url.searchParams;
  const theme = parseTheme(sp.get("theme"));
  const lang = parseLang(sp.get("lang"));
  const appUrl = await getBaseUrl();

  const tenant = await findEmbedTenant(rawToken);
  const locale: Locale = lang ?? tenant?.defaultLocale ?? "de";
  const t = getT(locale);
  const error = (status: number, title: string, text: string) => message(status, title, text, theme, appUrl, locale);
  if (!tenant) return error(404, t("exchange.embed.badLink.title"), t("exchange.embed.badLink.text"));

  const label = t(`exchange.embed.w.${widget}`);
  if (!(await isModuleOn(tenant.id, WIDGETS[widget].module))) return error(404, label, t("exchange.embed.moduleOff"));

  const shell = (title: string, subtitle: string | null, body: string, footerNote?: string | null) =>
    html(renderShell({ title, subtitle, clubName: tenant.name, logoUrl: embedLogoUrl(tenant), theme, brandColor: tenant.brandColor, body, appUrl, footerNote: footerNote ?? tenant.name, locale }));
  const now = new Date();

  if (widget === "calendar") {
    const kinds = parseKindFilter(sp.get("kind"), EVENT_KINDS);
    const limit = parseLimit(sp.get("limit"), 8, 1, 30);
    const { items, icalUrl } = await loadCalendar(tenant, { kinds, limit, baseUrl: appUrl, now, locale });
    const subtitle = kinds.length ? kinds.map((k) => kindLabel(k, locale, true)).join(", ") : tenant.name;
    return shell(t("exchange.embed.cal.title"), subtitle, renderCalendarBody(items, { icalUrl, emptyText: t("exchange.embed.cal.empty"), cancelledText: t("exchange.embed.cal.cancelled"), subscribeText: t("exchange.embed.cal.subscribe"), signupText: t("club.guest.submit") }));
  }

  if (widget === "times") {
    const groups = await loadTimes(tenant, locale);
    return shell(label, tenant.name, renderTimesBody(groups, { emptyText: t("exchange.embed.times.empty"), closedText: t("exchange.embed.times.closed"), note: t("exchange.embed.times.note") }));
  }

  if (widget === "ranking") {
    const program = sp.get("program") ?? "";
    const period = parsePeriod(sp.get("period"));
    if (!verifyEmbed(tenant.token, "ranking", { program, period: sp.get("period") ?? "" }, sp.get("sig"))) return error(403, label, t("exchange.embed.notReleased"));
    const board = await loadProgramRanking(tenant, program, period, now, locale);
    if (!board) return error(404, label, t("exchange.embed.rank.gone"));
    return shell(
      t("exchange.embed.rank.title", { program: board.programName }),
      t("exchange.embed.rank.sub", { period: board.periodLabel }),
      renderRankingBody(board.rows, {
        emptyText: t("exchange.embed.rank.empty"),
        note: board.total > board.rows.length ? t("exchange.embed.rank.shown", { n: board.rows.length, total: board.total }) : board.max ? t("exchange.embed.rank.max", { max: board.max }) : null,
      }),
    );
  }

  // championship
  const id = sp.get("id") ?? "";
  if (!verifyEmbed(tenant.token, "championship", { id }, sp.get("sig"))) return error(403, label, t("exchange.embed.notReleased"));
  const ch = await loadChampionshipRanking(tenant, id, locale);
  if (!ch) return error(404, label, t("exchange.embed.ch.gone"));
  return shell(
    ch.name,
    t("exchange.embed.ch.sub", { year: ch.year }),
    renderRankingBody(ch.rows, {
      emptyText: t("exchange.embed.ch.empty"),
      note: ch.unclassified ? t("exchange.embed.ch.unclassified", { n: ch.unclassified }) : null,
    }),
  );
}
