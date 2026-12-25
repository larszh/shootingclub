"use client";

import { useActionState, useMemo, useOptimistic, useState, useTransition } from "react";
import { Check, Search, UserPlus, Vote, X } from "lucide-react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { ActionButton } from "@/components/ui/action-button";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { isNavigationError, toast } from "@/lib/ui-feedback";
import { cn } from "@/lib/utils";
import { addGuestAction, excuseDeclinedAction, removeGuestAction, saveVotingStatusesAction, setAttendanceAction } from "../actions";
import type { AssemblyPerson } from "../queries";
import { attendanceTotals, neededVotes } from "../rules";

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const SHOWN = 60;
type Guest = { id: string; name: string };
type Patch = Pick<AssemblyPerson, "userId" | "state" | "canVote">;

/** Präsenz an der Tür: Name suchen, antippen, weiter. Mehrere Geräte gleichzeitig sind möglich. */
export function Attendance({ assemblyId, people, guests, statuses, voting, locked }: { assemblyId: string; people: AssemblyPerson[]; guests: Guest[]; statuses: Array<{ value: string; label: string }>; voting: string[]; locked: boolean }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [, start] = useTransition();
  const [rows, patch] = useOptimistic(people, (cur, p: Patch) => cur.map((x) => (x.userId === p.userId ? { ...x, ...p } : x)));
  const totals = attendanceTotals([...rows.filter((r) => r.state).map((r) => ({ state: r.state!, canVote: r.canVote })), ...guests.map(() => ({ state: "PRESENT", canVote: false }))]);
  const openDeclined = rows.filter((r) => r.declined && !r.state).length;
  const hits = useMemo(() => {
    const q = fold(query.trim());
    return q ? rows.filter((p) => fold(p.name).includes(q) || p.hint === query.trim()) : rows;
  }, [rows, query]);

  const set = (p: AssemblyPerson, state: AssemblyPerson["state"], canVote?: boolean) => start(async () => {
    patch({ userId: p.userId, state, canVote: canVote ?? (p.state ? p.canVote : p.memberVotes) });
    try {
      const r = await setAttendanceAction(assemblyId, p.userId, { state, canVote });
      if (!r.ok) toast.error(r.error);
    } catch (e) {
      if (isNavigationError(e)) throw e;
      toast.error(t("money.err.offline"));
    }
  });

  return (
    <div className="space-y-4">
      <Card className="grid grid-cols-3 divide-x divide-line text-center">
        {([["present", totals.present], ["voters", totals.voters], ["needed", totals.voters ? neededVotes("PRESENT", totals.voters) : 0]] as const).map(([k, n]) => (
          <div key={k} className="px-1.5 py-3"><p className="text-2xl font-semibold tabular-nums">{n}</p><p className="text-xs text-ink-3">{t(`club.gv.t.${k}`)}</p></div>
        ))}
      </Card>
      {locked ? null : (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium underline underline-offset-2">{t("club.gv.whoVotes")}</summary>
          <Card className="p-4">
            <p className="text-sm text-ink-2">{t("club.gv.whoVotesText")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {statuses.map((s) => {
                const on = voting.includes(s.value);
                return <ActionButton key={s.value} variant={on ? "primary" : "secondary"} aria-pressed={on} action={() => saveVotingStatusesAction(assemblyId, on ? voting.filter((v) => v !== s.value) : [...voting, s.value])} successMessage={false}>{on ? <Check className="h-4 w-4" aria-hidden /> : null}{s.label}</ActionButton>;
              })}
            </div>
          </Card>
        </details>
      )}
      {openDeclined && !locked ? <ActionButton variant="secondary" action={() => excuseDeclinedAction(assemblyId)}>{t(`club.gv.excuse.${openDeclined === 1 ? "one" : "other"}`, { n: openDeclined })}</ActionButton> : null}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("club.gv.search")} aria-label={t("club.gv.search")} className="pl-10" autoComplete="off" />
      </div>
      <Card className="divide-y divide-line overflow-hidden">
        {hits.length ? hits.slice(0, SHOWN).map((p) => (
          <div key={p.userId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2" data-person={p.name}>
            <div className="min-w-0 flex-1 basis-32">
              <p className="break-words font-medium">{p.name}</p>
              <p className="text-xs text-ink-3">{[p.hint, (p.state ? p.canVote : p.memberVotes) ? null : t("club.gv.noVote")].filter(Boolean).join(" · ")}</p>
            </div>
            <div className="ml-auto flex gap-1.5">
              {p.state === "PRESENT" && !locked ? (
                <Button type="button" variant="ghost" className="w-11 !px-0" aria-pressed={p.canVote} aria-label={t("club.gv.voteToggle", { name: p.name })} title={t(p.canVote ? "club.gv.hasVote" : "club.gv.noVote")} onClick={() => set(p, "PRESENT", !p.canVote)}><Vote className={cn("h-5 w-5", p.canVote ? "text-ok" : "text-ink-3 opacity-50")} aria-hidden /></Button>
              ) : null}
              <Button type="button" variant={p.state === "EXCUSED" ? "primary" : "secondary"} aria-pressed={p.state === "EXCUSED"} disabled={locked} onClick={() => set(p, p.state === "EXCUSED" ? null : "EXCUSED")}>{t("club.gv.excusedShort")}</Button>
              <Button type="button" variant={p.state === "PRESENT" ? "primary" : "secondary"} aria-pressed={p.state === "PRESENT"} disabled={locked} onClick={() => set(p, p.state === "PRESENT" ? null : "PRESENT")}>{p.state === "PRESENT" ? <Check className="h-4 w-4" aria-hidden /> : null}{t("club.gv.here")}</Button>
            </div>
          </div>
        )) : <p className="p-4 text-sm text-ink-3">{t("club.gv.nobody")}</p>}
      </Card>
      {hits.length > SHOWN ? <p className="px-1 text-xs text-ink-3">{t("club.gv.more", { n: hits.length - SHOWN })}</p> : null}
      <Guests assemblyId={assemblyId} guests={guests} locked={locked} />
    </div>
  );
}

function Guests({ assemblyId, guests, locked }: { assemblyId: string; guests: Guest[]; locked: boolean }) {
  const t = useT();
  const [state, action, pending] = useActionState(addGuestAction.bind(null, assemblyId), null);
  if (locked && !guests.length) return null;
  return (
    <Card className="p-4">
      <h3 className="font-medium">{t("club.gv.guests")}</h3>
      {guests.length ? (
        <ul className="mt-1 divide-y divide-line">
          {guests.map((g) => (
            <li key={g.id} className="flex min-h-11 items-center gap-2"><span className="min-w-0 flex-1 break-words">{g.name}</span>
              {locked ? null : <ActionButton variant="ghost" className="w-11 !px-0" aria-label={t("club.gv.guestRemove", { name: g.name })} action={() => removeGuestAction(assemblyId, g.id)}><X className="h-4 w-4" aria-hidden /></ActionButton>}</li>
          ))}
        </ul>
      ) : null}
      {locked ? null : (
        <form key={guests.length} onSubmit={submitKeepingValues(action)} className="mt-2 space-y-3" noValidate>
          <Field label={t("club.gv.guestName")} hint={t("club.gv.guestHint")} error={state && !state.ok ? state.fieldErrors?.name : undefined}><Input name="name" maxLength={190} autoComplete="off" /></Field>
          {state && !state.ok && !state.fieldErrors ? <Alert>{state.error}</Alert> : null}
          <SubmitButton pending={pending} variant="secondary"><UserPlus className="h-4 w-4" aria-hidden /> {t("club.gv.guestAdd")}</SubmitButton>
        </form>
      )}
    </Card>
  );
}
