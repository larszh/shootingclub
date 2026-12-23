import { Card } from "@/components/ui";
import { getT, type Locale } from "@/lib/i18n/core";
import { groupStats, type GroupStats, type Hits } from "@/modules/scores/hits";
import { TARGET_VIEW, TargetFace, TargetShots } from "./target-face";

export type HitPattern = { key: string; title: string; hits: Hits; maxPerShot: number; /** Schüsse insgesamt (auch ohne Lage) */ shotCount: number };

/** Ab so vielen Schüssen keine Nummern mehr in den Schusslöchern. */
const NUMBERED_MAX = 20;

function offsetText(g: GroupStats, locale: Locale): string {
  const t = getT(locale);
  return g.clock === null ? t("shooting.hits.centered") : t("shooting.hits.offsetValue", { clock: t("shooting.hits.clock", { h: g.clock }), rings: g.offsetRings.toFixed(1) });
}

/**
 * Karte «Trefferbild» einer Serie: Schüsse mit Lage, mittlerer Treffpunkt und Streuung.
 * Ohne Hooks, darum in Server- und Client-Komponenten verwendbar. Ohne eine einzige Lage: nichts.
 */
export function HitPatternCard({ pattern, locale, numbered = true }: { pattern: HitPattern; locale: Locale; numbered?: boolean }) {
  const t = getT(locale);
  const g = groupStats(pattern.hits, pattern.maxPerShot);
  if (!g) return null;
  const offset = offsetText(g, locale);
  const rings = (n: number | null) => (n === null ? "–" : t("shooting.hits.ringsN", { n: n.toFixed(1) }));
  return (
    <Card className="p-4">
      <h3 className="font-semibold">{pattern.title}</h3>
      <p className="text-xs text-ink-3">{t("shooting.hits.withPosition", { n: g.count, total: pattern.shotCount })}</p>
      <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <svg viewBox={`${-TARGET_VIEW} ${-TARGET_VIEW} ${TARGET_VIEW * 2} ${TARGET_VIEW * 2}`} role="img" aria-label={t("shooting.hits.patternAria", { n: g.count, offset })} className="aspect-square w-full max-w-72 shrink-0">
          <TargetFace maxPerShot={pattern.maxPerShot} />
          <TargetShots hits={pattern.hits} numbered={numbered && pattern.hits.length <= NUMBERED_MAX} />
          {g.count > 1 ? (
            <g transform={`translate(${g.center[0]} ${-g.center[1]})`} fill="none" className="stroke-ok" strokeWidth={0.018}>
              <circle r={Math.max(g.meanRadius, 0.02)} strokeDasharray="0.05 0.035" />
              <path d="M-0.07 0H0.07M0 -0.07V0.07" />
            </g>
          ) : null}
        </svg>
        <div className="w-full">
          <dl className="space-y-2 text-sm">
            <Row label={t("shooting.hits.center")} value={offset} />
            <Row label={t("shooting.hits.spread")} value={rings(g.spreadRings)} />
            <Row label={t("shooting.hits.meanRadius")} value={rings(g.meanRadiusRings)} />
          </dl>
          <p className="mt-2 text-xs text-ink-3">{g.count > 1 ? t("shooting.hits.legend") : t("shooting.hits.oneShot")}</p>
        </div>
      </div>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
      <dt className="text-ink-3">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{value}</dd>
    </div>
  );
}
