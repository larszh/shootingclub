import { zurichParts } from "@/lib/time";
import type { Locale } from "@/lib/i18n/core";
import { longDateL } from "@/modules/events/ui/i18n";

/** Beschriftung einer Antwort; Termine in der Sprache der Person, z.B. «Freitag, 8. Januar 2027, 19:00». */
export function optionLabel(o: { label: string; startsAt: Date | null; allDay: boolean }, locale: Locale) {
  if (!o.startsAt) return o.label;
  return `${longDateL(o.startsAt, locale)}${o.allDay ? "" : `, ${zurichParts(o.startsAt).timeStr}`}`;
}
