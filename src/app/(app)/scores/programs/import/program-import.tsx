"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileJson, ShieldAlert, Upload } from "lucide-react";
import { Alert, Badge, Button, Card, Field, Input, SectionTitle } from "@/components/ui";
import { Spinner } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { isNavigationError, isNetworkError, toast } from "@/lib/ui-feedback";
import { findSameName, PROGRAM_FILE_MAX_BYTES } from "@/modules/scores/program-exchange";
import { PROGRAM_FILE_MAX_KB } from "@/modules/scores/program-exchange-text";
import { importProgramAction, previewProgramImportAction, type ProgramImportPreview } from "@/modules/scores/program-exchange-actions";
import { formatDistances, maxShotValue, programTotals, stageZones } from "@/modules/scores/types";
import { disciplineText, officialKindText, positionText, scoringModeText, tCount } from "@/modules/scores/ui/labels";
import { ZoneLegend } from "@/modules/scores/ui/zone-legend";

/** Programm-Datei wählen, Vorschau prüfen, in den Verein übernehmen. */
export function ProgramImport() {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<ProgramImportPreview | null>(null);
  const [name, setName] = useState("");

  const guard = (fn: () => Promise<void>) =>
    start(async () => {
      setError(null);
      try {
        await fn();
      } catch (e) {
        if (isNavigationError(e)) throw e;
        setError(t(isNetworkError(e) ? "shooting.common.noConnectionRetry" : "adm1.common.failed"));
      }
    });

  const read = (file: File) =>
    guard(async () => {
      if (file.size > PROGRAM_FILE_MAX_BYTES) return setError(t("exchange.prog.err.tooLarge", { kb: PROGRAM_FILE_MAX_KB }));
      const content = await file.text();
      const res = await previewProgramImportAction(content);
      if (!res.ok) return setError(res.error);
      setText(content);
      setPreview(res.data!);
      setName(res.data!.program.name);
    });

  const save = () =>
    guard(async () => {
      const res = await importProgramAction({ text, name });
      if (!res.ok) return setError(res.error);
      if (res.message) toast.success(res.message);
      router.push(`/scores/programs/${res.data!.id}`);
    });

  const reset = () => {
    setPreview(null);
    setText("");
    setError(null);
  };

  if (!preview) {
    return (
      <div className="space-y-3">
        {error ? <Alert>{error}</Alert> : null}
        <Card className="animate-rise p-4">
          <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-control border-2 border-dashed border-line p-6 text-center transition-colors hover:bg-surface-2 has-focus-visible:border-accent">
            {pending ? <Spinner /> : <Upload className="h-8 w-8 text-ink-3" aria-hidden />}
            <span className="font-medium">{pending ? t("exchange.prog.reading") : t("exchange.prog.choose")}</span>
            <span className="text-xs text-ink-3">{t("exchange.prog.limit", { kb: PROGRAM_FILE_MAX_KB })}</span>
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              disabled={pending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                // Dieselbe Datei soll nach einer Korrektur erneut wählbar sein
                e.target.value = "";
                if (file) read(file);
              }}
            />
          </label>
        </Card>
        <p className="px-1 text-sm text-ink-3">{t("exchange.prog.how")}</p>
      </div>
    );
  }

  const p = preview.program;
  const totals = programTotals(p.stages, p.scoringMode);
  const same = findSameName(name, preview.existingNames);
  const hasMin = p.passMinScore !== null && p.passMinScore !== undefined;
  const hasZeros = p.passMaxZeros !== null && p.passMaxZeros !== undefined;

  return (
    <div className="space-y-3">
      {error ? <Alert>{error}</Alert> : null}
      <Card className="animate-rise space-y-3 p-4">
        <h2 className="flex items-center gap-2 font-semibold"><FileJson className="h-4 w-4" aria-hidden /> {t("exchange.prog.preview")}</h2>
        <Field label={t("exchange.prog.name")} hint={t("exchange.prog.nameHint")}>
          <Input name="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
        </Field>
        {same ? <Alert tone="warn">{t("exchange.prog.duplicate", { name: same })}</Alert> : null}
        <div className="flex flex-wrap gap-1.5">
          <Badge>{disciplineText(t, p.discipline)}</Badge>
          {p.weaponNote ? <Badge tone="outline">{p.weaponNote}</Badge> : null}
          <Badge tone="outline">{formatDistances(totals.distances)}</Badge>
          <Badge tone="outline">{tCount(t, "shooting.common.shots", totals.shots)} · {t("exchange.prog.max", { max: totals.max })}</Badge>
          <Badge>{scoringModeText(t, p.scoringMode)}</Badge>
        </div>
        {p.description ? <p className="whitespace-pre-line text-sm text-ink-2">{p.description}</p> : null}
      </Card>

      {p.officialKind || hasMin || hasZeros ? (
        <Alert tone="warn" title={t("exchange.prog.officialTitle")} icon={<ShieldAlert className="h-4 w-4" />}>
          <ul className="my-1 list-disc pl-5 font-medium">
            {p.officialKind ? <li>{t("exchange.prog.kind", { kind: officialKindText(t, p.officialKind) })}</li> : null}
            {hasMin ? <li>{t("exchange.prog.passMin", { n: p.passMinScore! })}</li> : null}
            {hasZeros ? <li>{t("exchange.prog.passZeros", { n: p.passMaxZeros! })}</li> : null}
          </ul>
          <p>{t("exchange.prog.officialText")}</p>
        </Alert>
      ) : null}

      <SectionTitle>{t("exchange.prog.stages")}</SectionTitle>
      <Card className="divide-y divide-line overflow-hidden">
        {p.stages.map((s, i) => (
          <div key={i} className="flex items-start gap-3 px-4 py-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold tabular-nums">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="font-medium">{s.name}</div>
              <div className="text-xs text-ink-3">
                {[
                  `${s.distanceM} m`,
                  tCount(t, "shooting.common.shots", s.shots),
                  p.scoringMode === "HITS" ? null : t("exchange.prog.max", { max: maxShotValue(s, p.scoringMode) }),
                  s.position ? positionText(t, s.position) : null,
                  s.timeLimitSec ? `${s.timeLimitSec} s` : null,
                  s.targetName || null,
                ].filter(Boolean).join(" · ")}
              </div>
              {s.note ? <div className="mt-0.5 text-xs text-ink-3 italic">{s.note}</div> : null}
              {p.scoringMode === "ZONES" ? <ZoneLegend zones={stageZones(s)} compact className="mt-1.5" t={t} /> : null}
            </div>
          </div>
        ))}
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={reset} disabled={pending}>{t("exchange.prog.other")}</Button>
        <Button type="button" className="flex-1" onClick={save} disabled={pending || name.trim().length < 2}>
          {pending ? <><Spinner /> {t("exchange.prog.saving")}</> : t("exchange.prog.save")}
        </Button>
      </div>
    </div>
  );
}
