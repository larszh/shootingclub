/**
 * Trefferbild: Lage der Schüsse auf der Scheibe (reine Logik, ohne DB und ohne React).
 *
 * Koordinaten [x, y] sind normiert: 1 = äusserer Rand der Wertungsfläche (Rand von Ring 1), x nach rechts,
 * y nach oben. `hits` läuft parallel zu den Schüssen einer Serie, null = Schuss ohne Lage.
 *
 * Die Scheibe ist allgemein: gleich breite Ringe von 1 bis zum Maximalring. Massgebend für die Punkte
 * bleibt immer der gespeicherte Schusswert; die Lage schlägt ihn bei der Eingabe nur vor.
 */

export type Hit = readonly [x: number, y: number];
/** Parallel zu den Schüssen einer Serie; null = ohne Lage. */
export type Hits = ReadonlyArray<Hit | null>;

/** Grösste erlaubte Koordinate (Schüsse neben der Wertungsfläche). */
export const HIT_LIMIT = 1.5;

/** Trefferlage gibt es nur bei Ringwertungen. */
export function supportsHits(mode: string): boolean {
  return mode === "RINGS_INT" || mode === "RINGS_DECIMAL";
}

const round4 = (n: number) => Math.round(n * 10_000) / 10_000 || 0;

/** Koordinate begrenzen und runden (Speicherformat). */
export function normalizeHit(x: number, y: number, limit = HIT_LIMIT): Hit {
  const c = (n: number) => round4(Math.max(-limit, Math.min(limit, n)));
  return [c(x), c(y)];
}

export function isHit(v: unknown): v is Hit {
  return Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= HIT_LIMIT);
}

/** Anzahl gleich breiter Ringe der Scheibe. */
export function ringCount(maxPerShot: number): number {
  return Math.max(1, Math.floor(maxPerShot));
}

/**
 * Ringwert aus der Lage. Eine Linie zählt zum höheren Ring, ausserhalb der Wertungsfläche 0.
 * Zehntel: innerhalb des Rings linear, im Zentrum höchstens Maximalring + 0.9 (z.B. 10.9).
 */
export function ringValue(hit: Hit, maxPerShot: number, decimal: boolean): number {
  const rings = ringCount(maxPerShot);
  const r = Math.hypot(hit[0], hit[1]);
  if (r > 1 + 1e-9) return 0;
  const v = 1 + (1 - r) * rings;
  if (!decimal) return Math.max(1, Math.min(rings, Math.floor(v + 1e-6)));
  return Math.max(1, Math.min(rings + 0.9, Math.floor(v * 10 + 1e-6) / 10));
}

/** Gespeichertes Trefferbild lesen; ungültige Einträge werden zu null, ohne eine einzige Lage null. */
export function parseHits(json: string | null | undefined, shotCount: number): Array<Hit | null> | null {
  if (!json) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  return Array.isArray(raw) ? fitHits(raw, shotCount) : null;
}

/** Liste auf die Schusszahl bringen (kürzen bzw. mit null auffüllen); ohne eine einzige Lage null. */
export function fitHits(hits: readonly unknown[] | null | undefined, shotCount: number): Array<Hit | null> | null {
  if (!hits) return null;
  const out = Array.from({ length: shotCount }, (_, i) => {
    const h = hits[i];
    return isHit(h) ? normalizeHit(h[0], h[1]) : null;
  });
  return out.some((h) => h !== null) ? out : null;
}

export function hitsToJson(hits: Hits | null | undefined): string | null {
  return hits && hits.some((h) => h !== null) ? JSON.stringify(hits) : null;
}

/**
 * Lagen für eine neue Schussliste ohne eigene Angabe zur Lage (ältere App, Gerät ohne Trefferbild):
 * Für den unveränderten Anfang der Liste bleiben die gespeicherten Lagen erhalten, ab der ersten
 * Abweichung gibt es keine Lage mehr (sonst gehörte sie zu einem anderen Schuss).
 */
export function carryHits(oldShots: readonly number[], oldHits: Hits | null | undefined, newShots: readonly number[]): Array<Hit | null> | null {
  if (!oldHits) return null;
  let same = 0;
  while (same < newShots.length && same < oldShots.length && oldShots[same] === newShots[same]) same += 1;
  return fitHits(oldHits.slice(0, same), newShots.length);
}

// --- Eingabe: Schüsse und Lagen gemeinsam ändern ------------------------------------------------

/** `hits` null = zu dieser Serie ist keine Lage bekannt (und es wird auch keine mitgeschickt). */
export type StageEntry = { shots: number[]; hits: Array<Hit | null> | null };

function padded(e: StageEntry): Array<Hit | null> {
  return Array.from({ length: e.shots.length }, (_, i) => e.hits?.[i] ?? null);
}

export function appendShot(e: StageEntry, value: number, hit: Hit | null): StageEntry {
  return { shots: [...e.shots, value], hits: e.hits || hit ? [...padded(e), hit] : null };
}

/** Letzten Schuss samt Lage entfernen. */
export function removeLastShot(e: StageEntry): StageEntry {
  return { shots: e.shots.slice(0, -1), hits: e.hits ? padded(e).slice(0, -1) : null };
}

/** Wert korrigieren, die Lage bleibt. */
export function replaceShotValue(e: StageEntry, index: number, value: number): StageEntry {
  if (index < 0 || index >= e.shots.length) return e;
  return { shots: e.shots.map((v, i) => (i === index ? value : v)), hits: e.hits ? padded(e) : null };
}

// --- Auswertung ---------------------------------------------------------------------------------

export type GroupStats = {
  /** Schüsse mit Lage */
  count: number;
  /** Mittlerer Treffpunkt (normiert) */
  center: Hit;
  /** Abstand des mittleren Treffpunkts vom Scheibenzentrum in Ringbreiten */
  offsetRings: number;
  /** Richtung als Uhrzeit 1–12 (12 = oben); null, wenn der Treffpunkt praktisch in der Mitte liegt */
  clock: number | null;
  /** Grösster Abstand zweier Schüsse in Ringbreiten; null bei weniger als zwei Schüssen */
  spreadRings: number | null;
  /** Mittlerer Abstand vom mittleren Treffpunkt in Ringbreiten; null bei weniger als zwei Schüssen */
  meanRadiusRings: number | null;
  /** Mittlerer Radius normiert (für die Zeichnung) */
  meanRadius: number;
};

/** Unter dieser Abweichung (in Ringbreiten) gilt der Treffpunkt als zentriert. */
export const CENTERED_RINGS = 0.05;

/** Uhrzeit-Richtung eines Punktes: 12 = oben, 3 = rechts, 6 = unten, 9 = links. */
export function clockDirection([x, y]: Hit): number {
  const hour = Math.round((Math.atan2(x, y) / (2 * Math.PI)) * 12);
  return ((hour + 11) % 12) + 1;
}

export function groupStats(hits: Hits | null | undefined, maxPerShot: number): GroupStats | null {
  const pts = (hits ?? []).filter((h): h is Hit => h !== null);
  if (!pts.length) return null;
  const rings = ringCount(maxPerShot);
  const n = pts.length;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n;
  const my = pts.reduce((a, p) => a + p[1], 0) / n;
  const offsetRings = Math.hypot(mx, my) * rings;
  let spread = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) spread = Math.max(spread, Math.hypot(pts[i]![0] - pts[j]![0], pts[i]![1] - pts[j]![1]));
  const meanRadius = pts.reduce((a, p) => a + Math.hypot(p[0] - mx, p[1] - my), 0) / n;
  return {
    count: n,
    center: [mx, my],
    offsetRings,
    clock: offsetRings < CENTERED_RINGS ? null : clockDirection([mx, my]),
    spreadRings: n < 2 ? null : spread * rings,
    meanRadiusRings: n < 2 ? null : meanRadius * rings,
    meanRadius,
  };
}
