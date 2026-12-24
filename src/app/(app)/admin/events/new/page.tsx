import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { getEventForEdit, requireEventsPermission } from "@/modules/events/queries";
import { db } from "@/lib/db";
import { blankEventDefaults, eventToDefaults, pollToDefaults } from "@/modules/events/form-defaults";
import { EventForm } from "@/modules/events/ui/event-form";
import { writingAvailability } from "@/modules/ai/content/service";
import { getRequestLocale, getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("misc.events.newTitle") };
}

export default async function NewEventPage({ searchParams }: { searchParams: Promise<{ copy?: string; poll?: string; option?: string }> }) {
  const ctx = await requireEventsPermission("events.manage");
  const sp = await searchParams;
  const source = sp.copy ? await getEventForEdit(ctx.tenant.id, sp.copy) : null;
  // Aus einer Terminumfrage: Titel, Datum und Uhrzeit übernehmen
  const chosen = sp.poll && sp.option ? await db.pollOption.findFirst({ where: { id: String(sp.option), pollId: String(sp.poll), startsAt: { not: null }, poll: { tenantId: ctx.tenant.id } }, select: { startsAt: true, allDay: true, poll: { select: { title: true } } } }) : null;
  const writing = await writingAvailability(ctx, "event");
  const t = getT(await getRequestLocale());
  const initial = source ? eventToDefaults(source, { keepId: false, shiftDays: 7 }) : chosen?.startsAt ? pollToDefaults({ title: chosen.poll.title, startsAt: chosen.startsAt, allDay: chosen.allDay }) : blankEventDefaults();
  return (
    <div>
      <PageHeader title={t(source ? "misc.events.copyTitle" : "misc.events.newTitle")} subtitle={source ? t("misc.events.copySub", { title: source.title }) : t("misc.events.newSub")} back={{ href: source ? `/events/${source.id}` : "/admin/events", label: t("misc.events.back") }} />
      <EventForm initial={initial} mode={source ? "copy" : "create"} writing={writing} />
    </div>
  );
}
