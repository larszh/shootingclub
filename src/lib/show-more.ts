/** Lange Listen: Wie viele Einträge zeigt die Seite? `raw` ist der Adress-Parameter `show`. */
export function showLimit(raw: string | string[] | undefined, step: number, max = 2000): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(n) && n > step ? Math.min(n, max) : step;
}

/** Aktuelle Adresse mit mehr Einträgen. Leere Parameter fallen weg. */
export function showMoreHref(path: string, params: Record<string, string | undefined | null>, show: number): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  q.set("show", String(show));
  return `${path}?${q.toString()}`;
}
