"use client";

import { useMemo, useRef, useState } from "react";
import { getT, type Locale } from "@/lib/i18n/core";
import { cn, formatScore } from "@/lib/utils";
import { normalizeHit, ringValue, type Hit, type Hits } from "@/modules/scores/hits";
import { TARGET_VIEW, TargetFace, TargetShots } from "./target-face";

/** So weit (px) darf der Finger über den Rand hinaus, bevor das Loslassen den Schuss abbricht. */
const CANCEL_MARGIN = 28;
/** Halbe Breite des Ausschnitts in der Lupe (normiert). */
const LOUPE = 0.24;

/**
 * Schusseingabe auf der Scheibe: Finger auflegen, mit Fadenkreuz und Lupe genau hinschieben,
 * Loslassen setzt den Schuss mit dem angezeigten Wert. Ausserhalb loslassen bricht ab.
 */
export function TargetEntry({ maxPerShot, decimal, hits, full, onPlace, locale }: { maxPerShot: number; decimal: boolean; hits: Hits; /** Serie vollständig: nur Anzeige */ full: boolean; onPlace: (value: number, hit: Hit) => void; locale: Locale }) {
  const t = useMemo(() => getT(locale), [locale]);
  const [aim, setAim] = useState<Hit | null>(null);
  const aimRef = useRef<Hit | null>(null);
  const pointer = useRef<number | null>(null);

  const moveTo = (hit: Hit | null) => {
    aimRef.current = hit;
    setAim(hit);
  };
  const locate = (e: React.PointerEvent<SVGSVGElement>): Hit | null => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left;
    const py = e.clientY - box.top;
    if (px < -CANCEL_MARGIN || py < -CANCEL_MARGIN || px > box.width + CANCEL_MARGIN || py > box.height + CANCEL_MARGIN) return null;
    return normalizeHit(((px / box.width) * 2 - 1) * TARGET_VIEW, -((py / box.height) * 2 - 1) * TARGET_VIEW, TARGET_VIEW);
  };
  const end = (commit: boolean) => {
    const hit = aimRef.current;
    pointer.current = null;
    moveTo(null);
    // Gesetzt wird, was zuletzt angezeigt war (beim Abheben verrutscht der Finger oft noch)
    if (commit && hit) onPlace(ringValue(hit, maxPerShot, decimal), hit);
  };

  const value = aim ? formatScore(ringValue(aim, maxPerShot, decimal), decimal) : null;
  // Lupe dort, wo der Finger nicht ist
  const loupeRight = !!aim && aim[0] < 0;
  const last = hits.reduce<number>((a, h, i) => (h ? i : a), -1);

  return (
    <div>
      <div className="relative mx-auto w-full max-w-md select-none [-webkit-touch-callout:none]">
        <svg
          viewBox={`${-TARGET_VIEW} ${-TARGET_VIEW} ${TARGET_VIEW * 2} ${TARGET_VIEW * 2}`}
          role="img"
          aria-label={t("shooting.hits.targetAria", { n: hits.filter((h) => h !== null).length })}
          className={cn("block aspect-square w-full rounded-card border border-line bg-surface", full ? "opacity-80" : "cursor-crosshair touch-none")}
          onPointerDown={(e) => {
            if (full || pointer.current !== null || e.button !== 0) return;
            pointer.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            moveTo(locate(e));
          }}
          onPointerMove={(e) => {
            if (pointer.current === e.pointerId) moveTo(locate(e));
          }}
          onPointerUp={(e) => {
            if (pointer.current === e.pointerId) end(true);
          }}
          onPointerCancel={(e) => {
            if (pointer.current === e.pointerId) end(false);
          }}
          onLostPointerCapture={(e) => {
            if (pointer.current === e.pointerId) end(false);
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <TargetFace maxPerShot={maxPerShot} />
          <TargetShots hits={hits} numbered highlight={last} />
          {aim ? <Crosshair hit={aim} reach={TARGET_VIEW} /> : null}
        </svg>
        {aim ? (
          <div className={cn("pointer-events-none absolute top-2 flex flex-col items-center gap-1", loupeRight ? "right-2" : "left-2")} aria-hidden>
            <svg viewBox={`${aim[0] - LOUPE} ${-aim[1] - LOUPE} ${LOUPE * 2} ${LOUPE * 2}`} className="h-32 w-32 rounded-full border-2 border-ink bg-surface shadow-lg">
              <TargetFace maxPerShot={maxPerShot} />
              <TargetShots hits={hits} numbered />
              <Crosshair hit={aim} reach={LOUPE} fine />
            </svg>
            <span className="min-w-16 rounded-control bg-ink px-3 py-1 text-center text-2xl font-semibold tabular-nums text-bg">{value}</span>
          </div>
        ) : null}
      </div>
      <p className="mt-2 text-center text-xs text-ink-3">{full ? t("shooting.hits.full") : t("shooting.hits.help")}</p>
      {!full ? <p className="mt-1 text-center text-xs text-ink-3">{t("shooting.hits.generic")}</p> : null}
    </div>
  );
}

function Crosshair({ hit, reach, fine = false }: { hit: Hit; reach: number; fine?: boolean }) {
  const [x, y] = [hit[0], -hit[1]];
  const w = fine ? 0.004 : 0.01;
  return (
    <g className="stroke-accent" strokeWidth={w} fill="none">
      <line x1={fine ? x - reach : -reach} x2={fine ? x + reach : reach} y1={y} y2={y} />
      <line x1={x} x2={x} y1={fine ? y - reach : -reach} y2={fine ? y + reach : reach} />
      <circle cx={x} cy={y} r={fine ? 0.02 : 0.05} />
    </g>
  );
}
