"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, HelpCircle, X } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Spinner } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/ui-feedback";
import { useT } from "@/components/locale";
import { votePollAction } from "../actions";
import type { VoteValue } from "../types";

type Option = { id: string; label: string };

/** Abstimmen: Auswahl als Liste, Termine mit Ja / Vielleicht / Nein. Gespeichert wird mit einem Knopf. */
export function VotePanel({ pollId, kind, multiple, options, mine }: { pollId: string; kind: string; multiple: boolean; options: Option[]; mine: Record<string, VoteValue> }) {
  const t = useT();
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, VoteValue>>(mine);
  const [pending, start] = useTransition();
  const voted = Object.keys(mine).length > 0;
  const changed = options.some((o) => (answers[o.id] ?? null) !== (mine[o.id] ?? null));
  const count = Object.keys(answers).length;

  const save = (next: Record<string, VoteValue>) =>
    start(async () => {
      try {
        const res = await votePollAction(pollId, Object.entries(next).map(([optionId, value]) => ({ optionId, value })));
        if (!res.ok) return void toast.error(res.error);
        setAnswers(next);
        if (res.message) toast.success(res.message);
        router.refresh();
      } catch {
        toast.error(t("shell.ui.failed"));
      }
    });
  const pick = (id: string) =>
    setAnswers((a) => {
      if (multiple) {
        const { [id]: had, ...rest } = a;
        return had ? rest : { ...a, [id]: "YES" };
      }
      return { [id]: "YES" };
    });
  const VALUES = [
    { v: "YES" as const, Icon: Check, on: "border-ok bg-ok text-white" },
    { v: "MAYBE" as const, Icon: HelpCircle, on: "border-warn bg-warn text-white" },
    { v: "NO" as const, Icon: X, on: "border-ink bg-ink text-bg" },
  ];

  return (
    <Card className="p-4">
      {kind === "DATE" ? (
        <ul className="divide-y divide-line">
          {options.map((o) => (
            <li key={o.id} className="flex items-center gap-3 py-2.5 first:pt-0">
              <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug">{o.label}</span>
              <span role="group" aria-label={o.label} className="flex shrink-0 gap-1.5">
                {VALUES.map(({ v, Icon, on }) => (
                  <button key={v} type="button" aria-pressed={answers[o.id] === v} aria-label={t(`club.poll.value.${v}`)} title={t(`club.poll.value.${v}`)} onClick={() => setAnswers((a) => ({ ...a, [o.id]: v }))}
                    className={cn("press flex h-11 w-11 items-center justify-center rounded-control border", answers[o.id] === v ? on : "border-line bg-surface text-ink-3")}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div role={multiple ? "group" : "radiogroup"} aria-label={t("club.poll.yourAnswer")} className="space-y-2">
          {options.map((o) => {
            const on = answers[o.id] === "YES";
            return (
              <label key={o.id} className={cn("press flex min-h-12 cursor-pointer items-center gap-3 rounded-control border px-3.5 py-2.5", on ? "border-accent bg-accent-soft" : "border-line")}>
                <input type={multiple ? "checkbox" : "radio"} name={`poll-${pollId}`} checked={on} onChange={() => pick(o.id)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                <span className="min-w-0 break-words text-[15px]">{o.label}</span>
              </label>
            );
          })}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button className="flex-1" disabled={pending || !count || !changed} onClick={() => save(answers)}>
          {pending ? <Spinner /> : null} {t(voted ? "club.poll.change" : "club.poll.vote")}
        </Button>
        {voted ? <Button variant="ghost" disabled={pending} onClick={() => save({})}>{t("club.poll.withdraw")}</Button> : null}
      </div>
    </Card>
  );
}
