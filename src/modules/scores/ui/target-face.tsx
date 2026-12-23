import { ringCount, type Hit, type Hits } from "@/modules/scores/hits";

/** Sichtbarer Bereich der Scheibe (1 = Rand der Wertungsfläche); etwas Rand für Schüsse daneben. */
export const TARGET_VIEW = 1.3;

/** Allgemeine Ringscheibe in normierten Koordinaten (nur SVG-Inhalt, ohne eigenes <svg>). */
export function TargetFace({ maxPerShot }: { maxPerShot: number }) {
  const rings = ringCount(maxPerShot);
  // Bei sehr vielen Ringen nur jeden n-ten zeichnen, sonst wird die Scheibe schwarz
  const step = rings > 20 ? Math.ceil(rings / 10) : 1;
  const black = Math.max(1, Math.round(rings * 0.4)) / rings;
  const radii = Array.from({ length: rings }, (_, i) => (i + 1) / rings).filter((_, i) => (rings - 1 - i) % step === 0);
  const labels = rings <= 12 ? Array.from({ length: rings - 1 }, (_, i) => i + 1) : [];
  return (
    <g>
      <circle r={1} className="fill-surface-2 stroke-ink-3" strokeWidth={0.008} />
      <circle r={black} className="fill-ink" />
      {radii.map((r) => (
        <circle key={r} r={r} fill="none" className={r < black - 1e-9 ? "stroke-bg" : "stroke-ink-3"} strokeOpacity={r < black - 1e-9 ? 0.7 : 1} strokeWidth={0.006} />
      ))}
      {labels.map((v) => {
        const r = (rings - v + 0.5) / rings;
        const cls = r < black ? "fill-bg" : "fill-ink-3";
        const size = Math.min(0.06, 0.6 / rings);
        return (
          <g key={v} className={cls} fontSize={size} textAnchor="middle" aria-hidden>
            <text x={r} y={size * 0.35}>{v}</text>
            <text x={-r} y={size * 0.35}>{v}</text>
          </g>
        );
      })}
    </g>
  );
}

/** Schusslöcher. `numbered` zeigt die Schuss-Nr., `highlight` hebt einen Schuss hervor (Index). */
export function TargetShots({ hits, numbered = false, highlight }: { hits: Hits; numbered?: boolean; highlight?: number }) {
  const r = numbered ? 0.045 : 0.035;
  return (
    <g>
      {hits.map((h, i) => (h ? <Shot key={i} hit={h} r={i === highlight ? r * 1.25 : r} label={numbered ? String(i + 1) : null} /> : null))}
    </g>
  );
}

function Shot({ hit, r, label }: { hit: Hit; r: number; label: string | null }) {
  return (
    <g transform={`translate(${hit[0]} ${-hit[1]})`}>
      <circle r={r} className="fill-accent stroke-bg" fillOpacity={label ? 1 : 0.8} strokeWidth={0.01} />
      {label ? <text textAnchor="middle" y={r * 0.38} fontSize={r * 1.1} fontWeight={600} className="fill-accent-ink">{label}</text> : null}
    </g>
  );
}
