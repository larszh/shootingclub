"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, CircleHelp, Search, UserCheck, X } from "lucide-react";
import { Alert, Badge, Button, Field, Input, Select } from "@/components/ui";
import { Dialog } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { isNavigationError, isNetworkError, toast } from "@/lib/ui-feedback";
import { rsvpCandidatesAction, setMemberRsvpAction, type RsvpCandidate } from "../member-rsvp-actions";
import { MAX_GUESTS, type RsvpStatus } from "../types";

const TONE: Record<RsvpStatus, "ok" | "warn" | "neutral"> = { YES: "ok", MAYBE: "warn", WAIT: "warn", NO: "neutral" };
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Mehr Treffer auf einmal hilft niemandem und macht die Liste auf dem Handy zäh. */
const SHOWN = 40;

/** «Für jemanden antworten»: Person suchen, Antwort setzen, nächste Person. */
export function MemberRsvpButton({ eventId }: { eventId: string }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<RsvpCandidate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [guests, setGuests] = useState(0);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<void>) => {
    setError(null);
    start(async () => {
      try {
        await fn();
      } catch (e) {
        if (isNavigationError(e)) throw e;
        setError(t(isNetworkError(e) ? "money.err.offline" : "money.err.generic"));
      }
    });
  };
  const show = () => {
    setOpen(true);
    setUserId(null);
    setQuery("");
    run(async () => {
      const r = await rsvpCandidatesAction(eventId);
      if (r.ok) setPeople(r.data ?? []);
      else setError(r.error);
    });
  };
  const person = people?.find((p) => p.userId === userId) ?? null;
  const pick = (p: RsvpCandidate) => {
    setUserId(p.userId);
    setGuests(p.guests);
    setError(null);
  };
  const save = (status: "YES" | "MAYBE" | "NO" | null) => run(async () => {
    if (!person) return;
    const r = await setMemberRsvpAction({ eventId, userId: person.userId, status, guests: status === "NO" || !status ? 0 : guests });
    if (!r.ok) return setError(r.error);
    setPeople((list) => list?.map((p) => (p.userId === person.userId ? { ...p, status: r.data?.status ?? null, guests: r.data?.guests ?? 0 } : p)) ?? null);
    if (r.message) toast.success(r.message);
    setUserId(null);
    setQuery("");
    router.refresh();
  });

  const hits = useMemo(() => {
    const q = fold(query.trim());
    return (people ?? []).filter((p) => !q || fold(p.name).includes(q));
  }, [people, query]);

  return (
    <>
      <Button type="button" variant="secondary" onClick={show}><UserCheck className="h-4 w-4" aria-hidden /> {t("club.forrsvp.button")}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={person ? person.name : t("club.forrsvp.title")} description={person ? undefined : t("club.forrsvp.text")}>
        <div className="space-y-3 pb-3">
          {error ? <Alert>{error}</Alert> : null}
          {!people ? (
            pending ? <p className="flex justify-center py-8 text-ink-3"><Spinner className="h-6 w-6" /></p> : null
          ) : person ? (
            <>
              {person.hint ? <p className="text-sm text-ink-3">{person.hint}</p> : null}
              {person.status ? <p className="text-sm text-ink-2">{t("club.forrsvp.current")} <Badge tone={TONE[person.status]}>{t(`money.events.rsvp.${person.status}`)}</Badge></p> : null}
              <Field label={t("money.events.rsvp.guests")}>
                <Select value={String(guests)} onChange={(e) => setGuests(Number(e.target.value))} disabled={pending}>
                  {Array.from({ length: MAX_GUESTS + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </Field>
              <div className="grid gap-2 sm:grid-cols-3">
                <Button type="button" disabled={pending} onClick={() => save("YES")}><Check className="h-4 w-4" aria-hidden /> {t("club.forrsvp.yes")}</Button>
                <Button type="button" variant="secondary" disabled={pending} onClick={() => save("NO")}><X className="h-4 w-4" aria-hidden /> {t("club.forrsvp.no")}</Button>
                <Button type="button" variant="secondary" disabled={pending} onClick={() => save("MAYBE")}><CircleHelp className="h-4 w-4" aria-hidden /> {t("money.events.rsvp.MAYBE")}</Button>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <Button type="button" variant="ghost" disabled={pending} onClick={() => setUserId(null)}><ChevronLeft className="h-4 w-4" aria-hidden /> {t("club.forrsvp.other")}</Button>
                {person.status ? <Button type="button" variant="ghost" className="text-danger" disabled={pending} onClick={() => save(null)}>{t("club.forrsvp.clear")}</Button> : null}
              </div>
            </>
          ) : (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
                <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("club.forrsvp.search")} aria-label={t("club.forrsvp.search")} className="pl-10" autoComplete="off" data-autofocus />
              </div>
              {hits.length ? (
                <ul className="max-h-[50dvh] divide-y divide-line overflow-y-auto overscroll-contain">
                  {hits.slice(0, SHOWN).map((p) => (
                    <li key={p.userId}>
                      <button type="button" onClick={() => pick(p)} className="press flex min-h-12 w-full items-center gap-3 rounded-control px-2 py-2 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{p.name}{p.guests ? <span className="font-normal text-ink-3"> + {p.guests}</span> : null}</span>
                          {p.hint ? <span className="block text-xs text-ink-3">{p.hint}</span> : null}
                        </span>
                        {p.status ? <Badge tone={TONE[p.status]}>{t(`money.events.rsvp.${p.status}`)}</Badge> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="py-3 text-sm text-ink-3">{t("club.forrsvp.nobody")}</p>}
              {hits.length > SHOWN ? <p className="text-xs text-ink-3">{t("club.forrsvp.more", { n: hits.length - SHOWN })}</p> : null}
            </>
          )}
        </div>
      </Dialog>
    </>
  );
}
