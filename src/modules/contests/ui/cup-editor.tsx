"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Shuffle, X } from "lucide-react";
import { Button, Card, Field, Input, SectionTitle, Select } from "@/components/ui";
import { Spinner } from "@/components/ui/form";
import { confirmDialog, toast } from "@/lib/ui-feedback";
import { useT } from "@/components/locale";
import { drawCupAction, saveRoundsAction } from "../actions";
import { MAX_ENTRIES, bracketSize } from "../bracket";
import { roundKey } from "./labels";

type Person = { id: string; name: string };

export function CupEditor({ contestId, members, initial, guests: initialGuests, drawn }: { contestId: string; members: Person[]; initial: string[]; guests: string[]; drawn: boolean }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [chosen, setChosen] = useState(() => new Set(initial));
  const [guests, setGuests] = useState(initialGuests);
  const [guest, setGuest] = useState("");
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("RANDOM");
  const n = chosen.size + guests.length;
  const byes = n >= 2 ? bracketSize(n) - n : 0;
  const shown = members.filter((m) => m.name.toLocaleLowerCase("de-CH").includes(query.trim().toLocaleLowerCase("de-CH")));
  const addGuest = () => {
    const name = guest.trim();
    if (name.length >= 2) {
      setGuests((g) => [...g, name]);
      setGuest("");
    }
  };
  async function draw() {
    if (drawn && !(await confirmDialog({ title: t("club.contest.redrawAsk"), message: t("club.contest.redrawText"), tone: "danger", confirmLabel: t("club.contest.redraw"), cancelLabel: t("misc.events.back") }))) return;
    start(async () => {
      try {
        const res = await drawCupAction(contestId, { userIds: [...chosen], guests, mode });
        if (!res.ok) return void toast.error(res.error);
        toast.success(res.message ?? "");
        router.push(`/championship/contests/${contestId}`);
      } catch {
        toast.error(t("shell.ui.failed"));
      }
    });
  }
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("club.contest.search")} aria-label={t("club.contest.search")} />
        <ul className="mt-2 max-h-96 divide-y divide-line overflow-y-auto">
          {shown.map((m) => (
            <li key={m.id}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3">
                <input type="checkbox" checked={chosen.has(m.id)} className="h-5 w-5 shrink-0 accent-[var(--accent)]"
                  onChange={(e) => setChosen((s) => { const x = new Set(s); if (e.target.checked) x.add(m.id); else x.delete(m.id); return x; })} />
                <span className="min-w-0 truncate text-[15px]">{m.name}</span>
              </label>
            </li>
          ))}
        </ul>
        {shown.length ? null : <p className="py-3 text-sm text-ink-3">{t("club.contest.noMatch")}</p>}
      </Card>
      <Card className="space-y-2 p-4">
        <p className="text-sm font-medium">{t("club.contest.guests")}</p>
        <p className="text-xs text-ink-3">{t("club.contest.guestsHint")}</p>
        {guests.map((g, i) => (
          <div key={`${g}-${i}`} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[15px]">{g}</span>
            <Button variant="ghost" className="w-11 shrink-0 px-0" aria-label={t("club.contest.remove", { name: g })} onClick={() => setGuests((l) => l.filter((_, j) => j !== i))}><X className="h-4 w-4" aria-hidden /></Button>
          </div>
        ))}
        <div className="flex gap-2">
          <Input value={guest} maxLength={80} onChange={(e) => setGuest(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addGuest(); } }} placeholder={t("club.contest.guestName")} aria-label={t("club.contest.guestName")} />
          <Button variant="secondary" className="w-11 shrink-0 px-0" aria-label={t("club.contest.guestAdd")} onClick={addGuest}><Plus className="h-4 w-4" aria-hidden /></Button>
        </div>
      </Card>
      <Card className="space-y-4 p-4">
        <p className="text-sm">{t(`club.contest.entries.${n === 1 ? "one" : "other"}`, { n })}{byes ? ` · ${t(`club.contest.byes.${byes === 1 ? "one" : "other"}`, { n: byes })}` : ""}</p>
        <Field label={t("club.contest.mode")} hint={t(`club.contest.modeHint.${mode}`)}>
          <Select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="RANDOM">{t("club.contest.mode.RANDOM")}</option>
            <option value="STRENGTH">{t("club.contest.mode.STRENGTH")}</option>
          </Select>
        </Field>
        <Button size="lg" className="w-full" disabled={pending || n < 2 || n > MAX_ENTRIES} onClick={draw}>{pending ? <Spinner /> : <Shuffle className="h-4 w-4" aria-hidden />} {t(drawn ? "club.contest.redraw" : "club.contest.draw")}</Button>
        {n > MAX_ENTRIES ? <p className="text-sm text-danger" role="alert">{t("club.contest.v.entriesMax")}</p> : null}
      </Card>
    </div>
  );
}

export function RoundDates({ contestId, rounds }: { contestId: string; rounds: Array<{ round: number; from: string; to: string }> }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [list, setList] = useState(rounds);
  const set = (round: number, p: Partial<{ from: string; to: string }>) => setList((l) => l.map((r) => (r.round === round ? { ...r, ...p } : r)));
  return (
    <>
      <SectionTitle>{t("club.contest.roundDates")}</SectionTitle>
      <Card className="space-y-3 p-4">
        <p className="text-xs text-ink-3">{t("club.contest.roundDatesHint")}</p>
        {list.map((r) => {
          const label = t(roundKey(r.round, list.length), { n: r.round });
          return (
            <fieldset key={r.round}>
              <legend className="mb-1 text-sm font-medium">{label}</legend>
              <div className="grid grid-cols-2 gap-2">
                <Input type="date" value={r.from} onChange={(e) => set(r.round, { from: e.target.value })} aria-label={`${label}: ${t("club.contest.f.from")}`} />
                <Input type="date" value={r.to} onChange={(e) => set(r.round, { to: e.target.value })} aria-label={`${label}: ${t("club.contest.f.to")}`} />
              </div>
            </fieldset>
          );
        })}
        <Button className="w-full" variant="secondary" disabled={pending} onClick={() => start(async () => {
          try {
            const res = await saveRoundsAction(contestId, list);
            if (!res.ok) return void toast.error(res.error);
            toast.success(res.message ?? "");
            router.refresh();
          } catch {
            toast.error(t("shell.ui.failed"));
          }
        })}>{pending ? <Spinner /> : null} {t("club.contest.saveDates")}</Button>
      </Card>
    </>
  );
}
