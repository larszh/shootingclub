import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { displayUserName, formatDate, getRequestLocale, getT } from "@/lib/i18n";
import { requireModule } from "@/lib/tenant";
import { formatScore } from "@/lib/utils";
import { dateSpan, groupBy, guestNameKey, isPlaceholderGuest } from "@/modules/scores/guest-assign";
import { ASSIGNED_LIST_LIMIT, GUEST_LIST_LIMIT, listAssignedGuests, listGuestResults, type GuestResultRow } from "@/modules/scores/guest-assign-queries";
import { listTenantMembers } from "@/modules/scores/queries";
import { GuestAssign, type GuestGroup, type GuestItem } from "./guest-assign";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("exchange.guest.title") };
}

export default async function GuestsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const ctx = await requireModule("scores");
  // Ändert Resultate anderer Personen: nur Trainer und Vorstand (wie der Resultat-Import)
  if (!ctx.can("match.viewAll")) redirect("/?denied=1");
  const { q } = await searchParams;
  const locale = await getRequestLocale();
  const t = getT(locale);
  const [guests, assigned, members] = await Promise.all([
    listGuestResults(ctx.tenant.id, locale, { take: GUEST_LIST_LIMIT }),
    listAssignedGuests(ctx.tenant.id, locale, { take: ASSIGNED_LIST_LIMIT }),
    listTenantMembers(ctx.tenant.id),
  ]);

  const item = (r: GuestResultRow): GuestItem => ({
    id: r.id,
    matchId: r.matchId,
    date: formatDate(r.date, locale),
    program: r.title ? `${r.program} · ${r.title}` : r.program,
    total: r.total === null ? null : formatScore(r.total, r.decimal),
    isOfficial: r.isOfficial,
  });
  const group = (key: string, rows: GuestResultRow[]): GuestGroup => {
    const first = rows[0]!;
    const span = dateSpan(rows.map((r) => r.date))!;
    const [from, to] = [formatDate(span.from, locale), formatDate(span.to, locale)];
    return {
      key,
      guest: displayUserName(first.guestName, t),
      member: first.memberName ? displayUserName(first.memberName, t) : null,
      distinct: !isPlaceholderGuest(first.guestName),
      period: from === to ? from : t("exchange.guest.period", { from, to }),
      items: rows.map(item),
    };
  };

  return (
    <div>
      <PageHeader title={t("exchange.guest.title")} subtitle={t("exchange.guest.subtitle")} back={{ href: "/scores", label: t("exchange.guest.back") }} />
      <GuestAssign
        guests={groupBy(guests, (r) => guestNameKey(r.guestName)).map((g) => group(g.key, g.rows))}
        assigned={groupBy(assigned, (r) => `${guestNameKey(r.guestName)}|${r.userId}`).map((g) => group(g.key, g.rows))}
        members={members.map((m) => ({ id: m.id, name: m.name }))}
        initialQuery={typeof q === "string" ? q.slice(0, 60) : ""}
        canVerify={ctx.can("results.verify")}
        guestLimit={guests.length >= GUEST_LIST_LIMIT ? GUEST_LIST_LIMIT : null}
        assignedLimit={assigned.length >= ASSIGNED_LIST_LIMIT ? ASSIGNED_LIST_LIMIT : null}
      />
    </div>
  );
}
