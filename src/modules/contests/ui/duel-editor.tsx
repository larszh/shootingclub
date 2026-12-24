"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui";
import { Spinner } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/ui-feedback";
import { useT } from "@/components/locale";
import { parseDecimalInput } from "@/modules/championship/types";
import { setDuelAction } from "../actions";

type Side = { name: string; score: number | null; manual: boolean };

/** Resultat oder Sieger eines Duells von Hand setzen (Gäste, Gleichstand, Nichtantreten). */
export function DuelEditor({ contestId, round, position, a, b, winner }: { contestId: string; round: number; position: number; a: Side; b: Side; winner: "A" | "B" | null }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [aScore, setA] = useState(a.manual && a.score !== null ? String(a.score) : "");
  const [bScore, setB] = useState(b.manual && b.score !== null ? String(b.score) : "");
  const [win, setWin] = useState<"A" | "B" | null>(winner);
  const touched = a.manual || b.manual || winner !== null;
  const num = (s: string) => (s.trim() === "" ? null : parseDecimalInput(s));
  const send = (v: { aScore: number | null; bScore: number | null; winner: "A" | "B" | null }) =>
    start(async () => {
      try {
        const res = await setDuelAction(contestId, { round, position, ...v });
        if (!res.ok) return void toast.error(res.error);
        toast.success(res.message ?? "");
        setOpen(false);
        router.refresh();
      } catch {
        toast.error(t("shell.ui.failed"));
      }
    });
  const save = () => {
    if ((aScore.trim() && num(aScore) === null) || (bScore.trim() && num(bScore) === null)) return void toast.error(t("club.contest.v.score"));
    send({ aScore: num(aScore), bScore: num(bScore), winner: win });
  };
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="press min-h-11 text-sm font-medium text-accent">{t("club.contest.duelEdit")}</button>;
  return (
    <div className="mt-2 space-y-3 border-t border-line pt-3">
      {([["A", a, aScore, setA], ["B", b, bScore, setB]] as const).map(([key, side, val, set]) => (
        <div key={key} className="flex items-center gap-2">
          <Input value={val} onChange={(e) => set(e.target.value)} inputMode="decimal" className="w-24 shrink-0" aria-label={t("club.contest.scoreOf", { name: side.name })} placeholder={side.score !== null && !side.manual ? String(side.score) : "–"} />
          <button type="button" aria-pressed={win === key} onClick={() => setWin(win === key ? null : key)} className={cn("press h-11 min-w-0 flex-1 truncate rounded-control border px-3 text-sm font-medium", win === key ? "border-ok bg-ok text-white" : "border-line text-ink-2")}>{t("club.contest.wins", { name: side.name })}</button>
        </div>
      ))}
      <p className="text-xs text-ink-3">{t("club.contest.duelHint")}</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={save}>{pending ? <Spinner /> : null} {t("adm2.common.save")}</Button>
        {touched ? <Button variant="secondary" disabled={pending} onClick={() => { setA(""); setB(""); setWin(null); send({ aScore: null, bScore: null, winner: null }); }}>{t("club.contest.duelAuto")}</Button> : null}
        <Button variant="ghost" disabled={pending} onClick={() => setOpen(false)}>{t("misc.events.back")}</Button>
      </div>
    </div>
  );
}
