"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { getT, type Locale, type TFunction } from "@/lib/i18n/core";
import { formatScore } from "@/lib/utils";
import type { StoredStage } from "@/modules/scores/save-decision";
import { firedShots, stageTotal, zoneForValue, type Stage } from "@/modules/scores/types";
import { tCount } from "./labels";
import { formatZonePoints } from "./zone-legend";

function valueText(v: number, stage: Stage | undefined, mode: string): string {
  if (mode === "HITS") return v ? "✓" : "✗";
  if (mode === "ZONES") return (stage && zoneForValue(stage, v)?.key) ?? formatZonePoints(v);
  return formatScore(v, mode === "RINGS_DECIMAL" || !Number.isInteger(v));
}

function Version({ label, version, stage, mode, t }: { label: string; version: StoredStage; stage: Stage | undefined; mode: string; t: TFunction }) {
  const positions = version.hits?.filter((h) => h !== null).length ?? 0;
  const total = stageTotal(version.shots);
  return (
    <div className="rounded-control bg-surface-2 p-3">
      <p className="text-xs text-ink-3">{label}</p>
      <p className="mt-0.5 text-sm font-semibold">
        {tCount(t, "shooting.common.shots", stage ? firedShots(stage, version.shots, mode) : version.shots.length)}
        {version.shots.length ? ` · ${t("shooting.conflict.total", { total: formatScore(total, !Number.isInteger(total) || mode === "RINGS_DECIMAL") })}` : ""}
      </p>
      <p className="mt-1 break-words text-base tabular-nums">{version.shots.length ? version.shots.map((v) => valueText(v, stage, mode)).join("  ") : t("shooting.conflict.empty")}</p>
      {positions ? <p className="mt-1 text-xs text-ink-3">{tCount(t, "shooting.conflict.positions", positions)}</p> : null}
    </div>
  );
}

/** Dieselbe Serie wurde auf zwei Geräten geändert: beide Stände zeigen und entscheiden lassen. */
export function StageConflictCard({ title, stage, mode, stored, mine, onDecide, locale }: { title: string; stage: Stage | undefined; mode: string; stored: StoredStage; mine: StoredStage; onDecide: (choice: "server" | "mine") => Promise<unknown>; locale: Locale }) {
  const t = getT(locale);
  const [busy, setBusy] = useState(false);
  const decide = (choice: "server" | "mine") => {
    setBusy(true);
    void onDecide(choice).finally(() => setBusy(false));
  };
  return (
    <Card className="border-warn/50 p-4" role="alert">
      <h3 className="flex items-start gap-2 font-semibold"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn" aria-hidden /> {t("shooting.conflict.title")}</h3>
      <p className="mt-1 text-sm text-ink-3">{title}</p>
      <div className="mt-3 grid gap-2">
        <Version label={t("shooting.conflict.stored")} version={stored} stage={stage} mode={mode} t={t} />
        <Version label={t("shooting.conflict.mine")} version={mine} stage={stage} mode={mode} t={t} />
      </div>
      <p className="mt-3 text-xs text-ink-3">{t("shooting.conflict.hint")}</p>
      <div className="mt-3 grid gap-2">
        <Button type="button" className="h-auto min-h-11 whitespace-normal py-2" disabled={busy} onClick={() => decide("server")}>{t("shooting.conflict.useStored")}</Button>
        <Button type="button" variant="secondary" className="h-auto min-h-11 whitespace-normal py-2" disabled={busy} onClick={() => decide("mine")}>{t("shooting.conflict.useMine")}</Button>
      </div>
    </Card>
  );
}
