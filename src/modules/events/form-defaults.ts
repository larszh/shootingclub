import { addDays, todayZurich, zurichParts } from "@/lib/time";
import { isEventKind } from "./types";
import type { EventFormDefaults } from "./ui/event-form";

type EventRow = {
  id: string; title: string; kind: string; startsAt: Date; endsAt: Date | null; allDay: boolean; location: string | null;
  description: string | null; rsvpEnabled: boolean; publicSignup: boolean; capacity: number | null; rsvpDeadline: Date | null; guestPriceCents: number | null;
};

export function blankEventDefaults(): EventFormDefaults {
  return {
    title: "", kind: "TRAINING", date: todayZurich(), allDay: false, timeFrom: "18:30", timeTo: "20:30", endDate: "",
    location: "", description: "", rsvpEnabled: true, publicSignup: false, capacity: "", guestPrice: "", deadlineDate: "", deadlineTime: "",
  };
}

/** Formularwerte aus einem bestehenden Anlass; `shiftDays` verschiebt alle Daten (Duplizieren). */
export function eventToDefaults(e: EventRow, opts: { keepId: boolean; shiftDays?: number; titleSuffix?: string }): EventFormDefaults {
  const shift = opts.shiftDays ?? 0;
  const start = zurichParts(e.startsAt);
  const end = e.endsAt ? zurichParts(e.endsAt) : null;
  const deadline = e.rsvpDeadline ? zurichParts(e.rsvpDeadline) : null;
  return {
    id: opts.keepId ? e.id : undefined,
    title: e.title + (opts.titleSuffix ?? ""),
    kind: isEventKind(e.kind) ? e.kind : "OTHER",
    date: addDays(start.dateStr, shift),
    allDay: e.allDay,
    timeFrom: e.allDay ? "" : start.timeStr,
    timeTo: !e.allDay && end ? end.timeStr : "",
    endDate: e.allDay && end && end.dateStr !== start.dateStr ? addDays(end.dateStr, shift) : "",
    location: e.location ?? "",
    description: e.description ?? "",
    rsvpEnabled: e.rsvpEnabled,
    publicSignup: e.publicSignup,
    capacity: e.capacity ? String(e.capacity) : "",
    guestPrice: e.guestPriceCents ? (e.guestPriceCents / 100).toFixed(2) : "",
    deadlineDate: deadline ? addDays(deadline.dateStr, shift) : "",
    deadlineTime: deadline ? deadline.timeStr : "",
  };
}

/** Anlass aus einem Termin einer Umfrage; Ende zwei Stunden später, höchstens bis zum Ende des Tages. */
export function pollToDefaults(o: { title: string; startsAt: Date; allDay: boolean }): EventFormDefaults {
  const p = zurichParts(o.startsAt);
  const end = zurichParts(new Date(o.startsAt.getTime() + 2 * 3_600_000));
  return {
    ...blankEventDefaults(), title: o.title.slice(0, 120), kind: "OTHER", date: p.dateStr, allDay: o.allDay,
    timeFrom: o.allDay ? "" : p.timeStr, timeTo: o.allDay ? "" : end.dateStr === p.dateStr ? end.timeStr : "23:59",
  };
}
