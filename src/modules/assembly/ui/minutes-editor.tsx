"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Badge, Button, Card, Field, Input, Textarea } from "@/components/ui";
import { Spinner } from "@/components/ui/form";
import { useT } from "@/components/locale";
import type { ActionResult } from "@/lib/action-result";
import { isNavigationError, isNetworkError } from "@/lib/ui-feedback";
import { saveHeadAction, saveMinutesAction } from "../actions";
import { neededVotes, tally, tooManyVotes, type ItemKind, type Majority } from "../rules";

type Status = { kind: "idle" | "dirty" | "saving" | "saved" } | { kind: "error"; text: string };

/** Alle offenen Felder der Seite. Vor der Freigabe muss alles gespeichert sein, danach ist das Protokoll gesperrt. */
const openEditors = new Set<() => Promise<boolean>>();
export async function saveAllMinutes(): Promise<boolean> {
  const done = await Promise.all([...openEditors].map((save) => save()));
  return done.every(Boolean);
}

/**
 * Speichert beim Verlassen eines Feldes und 3 Sekunden nach dem letzten Tippen: An der Versammlung
 * denkt niemand an «Speichern». Bei Fehlern bleibt der Text stehen, und das nächste Speichern holt es nach.
 */
function useAutosave<T>(value: T, save: (v: T) => Promise<ActionResult>) {
  const t = useT();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const saved = useRef(JSON.stringify(value));
  const latest = useRef(value);
  const running = useRef<Promise<boolean> | null>(null);
  const saveRef = useRef(save);
  const json = JSON.stringify(value);
  useEffect(() => {
    latest.current = value;
    saveRef.current = save;
  });

  const run = async () => {
    try {
      // Während des Speicherns weitergetippt? Dann gleich nochmals.
      while (JSON.stringify(latest.current) !== saved.current) {
        const sending = JSON.stringify(latest.current);
        setStatus({ kind: "saving" });
        const r = await saveRef.current(latest.current);
        if (!r.ok) {
          setStatus({ kind: "error", text: r.error });
          return false;
        }
        saved.current = sending;
        setStatus({ kind: "saved" });
      }
      return true;
    } catch (e) {
      if (isNavigationError(e)) throw e;
      setStatus({ kind: "error", text: t(isNetworkError(e) ? "club.gv.offline" : "money.err.generic") });
      return false;
    }
  };
  /** Läuft schon ein Speichern, wird darauf gewartet. Ergebnis: Ist alles gespeichert? */
  const flush = () => {
    running.current ??= run().finally(() => {
      running.current = null;
    });
    return running.current;
  };
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });

  useEffect(() => {
    if (json === saved.current) return;
    setStatus((s) => (s.kind === "saving" ? s : { kind: "dirty" }));
    const timer = setTimeout(() => void flushRef.current(), 3000);
    return () => clearTimeout(timer);
  }, [json]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (JSON.stringify(latest.current) !== saved.current) e.preventDefault();
    };
    const retry = () => void flushRef.current();
    const save = () => flushRef.current();
    openEditors.add(save);
    window.addEventListener("beforeunload", warn);
    window.addEventListener("online", retry);
    return () => {
      openEditors.delete(save);
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("online", retry);
      // Reiter gewechselt, bevor die 3 Sekunden um waren
      void flushRef.current();
    };
  }, []);
  return { status, flush };
}

function SaveState({ status, retry }: { status: Status; retry: () => void }) {
  const t = useT();
  return (
    <p className="flex min-h-6 items-center gap-1.5 text-xs text-ink-3" role="status">
      {status.kind === "saving" ? <><Spinner className="h-3.5 w-3.5" /> {t("club.gv.saving")}</>
        : status.kind === "saved" ? <><Check className="h-3.5 w-3.5 text-ok" aria-hidden /> {t("club.gv.saved")}</>
          : status.kind === "dirty" ? t("club.gv.unsaved")
            : status.kind === "error" ? <span className="text-danger">{status.text} <button type="button" className="min-h-11 font-medium underline underline-offset-2" onClick={retry}>{t("club.gv.retry")}</button></span> : null}
    </p>
  );
}

export function HeadEditor({ assemblyId, head }: { assemblyId: string; head: { chair: string; secretary: string; counters: string } }) {
  const t = useT();
  const [v, setV] = useState(head);
  const { status, flush } = useAutosave(v, (x) => saveHeadAction(assemblyId, null, toForm(x)));
  return (
    <Card className="space-y-3 p-4" onBlur={() => void flush()}>
      <div className="grid gap-3 sm:grid-cols-3">
        {(["chair", "secretary", "counters"] as const).map((k) => (
          <Field key={k} label={t(`club.gv.${k}`)}><Input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} maxLength={190} autoComplete="off" /></Field>
        ))}
      </div>
      <SaveState status={status} retry={() => void flush()} />
    </Card>
  );
}

function toForm(o: Record<string, string>) {
  const fd = new FormData();
  for (const [k, x] of Object.entries(o)) fd.set(k, x);
  return fd;
}

export type MinutesItem = {
  id: string; nr: number; kind: ItemKind; title: string; description: string | null; majority: Majority; minutes: string | null;
  yes: number | null; no: number | null; abstain: number | null; presentCount: number | null; result: "ACCEPTED" | "REJECTED" | null;
};

const str = (n: number | null) => (n === null ? "" : String(n));

export function MinutesItemEditor({ assemblyId, item, voters }: { assemblyId: string; item: MinutesItem; voters: number }) {
  const t = useT();
  const [v, setV] = useState<{ minutes: string; yes: string; no: string; abstain: string; result: "" | "ACCEPTED" | "REJECTED" }>({
    minutes: item.minutes ?? "", yes: str(item.yes), no: str(item.no), abstain: str(item.abstain), result: item.result ?? "",
  });
  const { status, flush } = useAutosave(v, (x) => saveMinutesAction(assemblyId, item.id, null, toForm(x)));
  const count = { yes: Number(v.yes || 0), no: Number(v.no || 0), abstain: Number(v.abstain || 0) };
  const present = item.presentCount !== null && !tooManyVotes(count, item.presentCount) ? item.presentCount : voters;
  const counted = v.yes !== "" || v.no !== "" || v.abstain !== "";
  const outcome = counted ? tally(item.majority, count, present) : null;
  const needed = neededVotes(item.majority, present);

  // Aus den Zahlen folgt das Ergebnis. Bei Stimmengleichheit entscheidet die Versammlung bzw. der Vorsitz.
  const setNumbers = (n: Partial<Record<"yes" | "no" | "abstain", string>>) => {
    const next = { ...v, ...n };
    const c = { yes: Number(next.yes || 0), no: Number(next.no || 0), abstain: Number(next.abstain || 0) };
    const o = next.yes === "" && next.no === "" ? null : tally(item.majority, c, present);
    setV({ ...next, result: o === null || o === "TIE" ? "" : o });
  };

  return (
    <Card className="space-y-3 p-4" onBlur={() => void flush()} data-item={item.nr}>
      <div>
        <h3 className="break-words font-semibold">{item.nr}. {item.title}</h3>
        {item.description ? <p className="mt-1 whitespace-pre-line break-words text-sm text-ink-2">{item.description}</p> : null}
      </div>
      <Field label={t("club.gv.minutesText")}><Textarea value={v.minutes} onChange={(e) => setV({ ...v, minutes: e.target.value })} maxLength={10_000} className="min-h-24" /></Field>
      {item.kind === "INFO" ? null : (
        <fieldset className="space-y-3 border-t border-line pt-3">
          <legend className="sr-only">{t(`club.gv.kind.${item.kind}`)}</legend>
          <div className="grid grid-cols-3 gap-2">
            {(["yes", "no", "abstain"] as const).map((k) => (
              <Field key={k} label={t(`club.gv.${k}`)}><Input value={v[k]} onChange={(e) => setNumbers({ [k]: e.target.value.replace(/\D/g, "").slice(0, 4) })} inputMode="numeric" autoComplete="off" className="text-center tabular-nums" /></Field>
            ))}
          </div>
          {voters ? <Button type="button" variant="secondary" onClick={() => setNumbers({ yes: String(voters), no: "0", abstain: "0" })}>{t("club.gv.unanimous", { n: voters })}</Button> : null}
          <p className="text-sm text-ink-2">
            {counted && tooManyVotes(count, present) ? <span className="text-danger">{t("club.gv.err.tooMany", { n: count.yes + count.no + count.abstain, present })}</span>
              : outcome === "TIE" ? t("club.gv.tie")
                : needed !== null ? t("club.gv.needed", { needed, present }) : t("club.gv.neededCast")}
          </p>
          <div role="group" aria-label={t("club.gv.result")} className="grid grid-cols-2 gap-2">
            {(["ACCEPTED", "REJECTED"] as const).map((r) => {
              const on = v.result === r;
              // Nochmals antippen nimmt das Ergebnis zurück
              return <Button key={r} type="button" variant={on ? "primary" : "secondary"} className="!px-2" aria-pressed={on} onClick={() => setV({ ...v, result: on ? "" : r })}>{on ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}{t(`club.gv.res.${item.kind}.${r}`)}</Button>;
            })}
          </div>
          {counted ? null : <p className="text-xs text-ink-3">{t("club.gv.noCountHint")}</p>}
        </fieldset>
      )}
      <SaveState status={status} retry={() => void flush()} />
    </Card>
  );
}

export function ResultBadge({ kind, result }: { kind: ItemKind; result: "ACCEPTED" | "REJECTED" }) {
  const t = useT();
  return <Badge tone={result === "ACCEPTED" ? "ok" : "danger"}>{t(`club.gv.res.${kind}.${result}`)}</Badge>;
}
