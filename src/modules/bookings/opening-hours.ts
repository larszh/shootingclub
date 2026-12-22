/**
 * Öffnungszeiten der Reservationen: reine Hilfsfunktionen (Client und Server).
 * Ein Bereich ist [von, bis] in Schweizer Zeit; «24:00» ist nur als Ende erlaubt (Mitternacht).
 */
export type TimeRange = [string, string];

export const FULL_DAY: TimeRange = ["00:00", "24:00"];

export function timeToMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h! * 60 + m!;
}

export function minutesToTime(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/**
 * Behelfszeiten wie 00:01 und 23:59 auf die gemeinte Zeit setzen (00:00, 24:00). Sonst beginnt
 * das ganze Buchungsraster eine Minute daneben (00:01, 00:31, 01:01 …). Nur Abweichungen von
 * genau einer Minute zu einer Fünferzeit werden korrigiert, alles andere bleibt wie erfasst.
 */
export function normalizeRange([from, to]: TimeRange): TimeRange {
  const a = timeToMinutes(from);
  const b = timeToMinutes(to);
  return [minutesToTime(a % 5 === 1 ? a - 1 : a), minutesToTime(b % 5 === 4 ? b + 1 : b)];
}

export function isFullDay(ranges: ReadonlyArray<TimeRange> | undefined) {
  return !!ranges?.some(([a, b]) => a === FULL_DAY[0] && b === FULL_DAY[1]);
}
