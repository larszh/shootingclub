"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleHelp, Hourglass, Minus, Plus, X } from "lucide-react";
import { Alert, Button, Card, Input } from "@/components/ui";
import { Spinner } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { isNavigationError, isNetworkError } from "@/lib/ui-feedback";
import { getT, type Locale } from "@/lib/i18n/core";
import { localizeMessage, tPlural } from "@/modules/billing/ui/i18n";
import { rsvpAction } from "../actions";
import { MAX_GUESTS, type RsvpStatus } from "../types";
import { rsvpLabel, rsvpMyLabel } from "./i18n";

type Props = {
  eventId: string;
  open: boolean;
  /** schon in der Sprache der Person */
  closedReason: string | null;
  mine: { status: RsvpStatus; guests: number; note: string | null } | null;
  capacity: number | null;
  seatsTaken: number;
  deadlineLabel: string | null;
  /** Rang auf der Warteliste (nur wenn ich warte) */
  position?: number | null;
  /** Anmeldefrist vorbei, abmelden geht aber noch */
  canLeave?: boolean;
  locale?: Locale;
};

const OPTIONS: Array<{ status: RsvpStatus; icon: React.ComponentType<{ className?: string }>; active: string }> = [
  { status: "YES", icon: Check, active: "bg-ok text-ok-ink border-ok" },
  { status: "MAYBE", icon: CircleHelp, active: "bg-warn text-warn-ink border-warn" },
  { status: "NO", icon: X, active: "bg-ink text-bg border-ink" },
];

export function RsvpPanel({ eventId, open, closedReason, mine, capacity, seatsTaken, deadlineLabel, position = null, canLeave = false, locale = "de" }: Props) {
  const t = getT(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<RsvpStatus | null>(null);
  const [status, setStatus] = useState<RsvpStatus | null>(mine?.status ?? null);
  const [guests, setGuests] = useState(mine?.guests ?? 0);
  const [note, setNote] = useState(mine?.note ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showExtras, setShowExtras] = useState(!!(mine && (mine.guests > 0 || mine.note)));

  // Plätze, die ohne meine eigene Zusage belegt sind
  const mySeats = mine?.status === "YES" ? 1 + mine.guests : 0;
  const freeForMe = capacity === null ? null : capacity - (seatsTaken - mySeats);
  const yesBlocked = freeForMe !== null && freeForMe < 1;
  const waiting = status === "WAIT";
  // Mit so vielen Begleitpersonen reicht der Platz nicht
  const tooMany = freeForMe !== null && 1 + guests > freeForMe && !(mine?.status === "YES" && guests <= mine.guests);

  // Hat der Server anders entschieden (von der Warteliste nachgerückt), dessen Stand zeigen
  const serverKey = mine ? `${mine.status}:${mine.guests}` : "";
  const [seen, setSeen] = useState(serverKey);
  if (seen !== serverKey) {
    setSeen(serverKey);
    setStatus(mine?.status ?? null);
    setGuests(mine?.guests ?? 0);
  }

  function save(next: RsvpStatus) {
    setBusy(next);
    setMsg(null);
    start(async () => {
      let r: Awaited<ReturnType<typeof rsvpAction>>;
      try {
        r = await rsvpAction({ eventId, status: next, guests: next === "NO" ? 0 : guests, note });
      } catch (err) {
        if (isNavigationError(err)) throw err;
        setBusy(null);
        setMsg({ ok: false, text: isNetworkError(err) ? t("money.err.offline") : t("money.err.generic") });
        return;
      }
      setBusy(null);
      if (r.ok) {
        setStatus(next);
        if (next === "NO") setGuests(0); // Server speichert bei Absage 0 Begleitpersonen
        setMsg({ ok: true, text: r.message ?? t("money.common.saved") });
        router.refresh();
      } else {
        setMsg({ ok: false, text: localizeMessage(r.error, locale) });
      }
    });
  }

  if (!open) {
    return (
      <Card className="p-4">
        <p className="text-sm font-medium">{status ? t("money.events.rsvp.yourAnswer", { answer: rsvpMyLabel(status, locale) }) : t("money.events.rsvp.closed")}</p>
        {closedReason && !(canLeave && (status === "YES" || waiting)) ? <p className="mt-1 text-sm text-ink-3">{closedReason}</p> : null}
        {canLeave && (status === "YES" || waiting) ? (
          <>
            {waiting && position ? <p className="mt-1 text-sm text-ink-2">{t("club.wait.position", { n: position })}</p> : null}
            <p className="mt-1 text-sm text-ink-3">{t("club.wait.lateLeave")}</p>
            <Button type="button" variant="secondary" className="mt-3 w-full" disabled={pending} onClick={() => save("NO")}>{pending ? <Spinner /> : <X className="h-4 w-4" aria-hidden />} {t(waiting ? "club.wait.leave" : "club.wait.lateLeaveBtn")}</Button>
          </>
        ) : null}
        {msg ? <div className="mt-3"><Alert tone={msg.ok ? "ok" : "error"}>{msg.text}</Alert></div> : null}
      </Card>
    );
  }

  return (
    <Card className="animate-rise p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{status ? rsvpMyLabel(status, locale) : t("money.events.rsvp.question")}</h2>
        {deadlineLabel ? <span className="text-xs text-ink-3">{t("money.events.rsvp.until", { deadline: deadlineLabel })}</span> : null}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label={t("money.events.rsvp.groupLabel")}>
        {OPTIONS.map((o) => {
          const active = status === o.status;
          const disabled = pending || (o.status === "YES" && yesBlocked && status !== "YES");
          return (
            <button key={o.status} type="button" disabled={disabled} aria-pressed={active} onClick={() => save(o.status)}
              className={cn("press flex h-16 flex-col items-center justify-center gap-1 rounded-control border text-sm font-semibold transition-colors disabled:opacity-45",
                active ? o.active : "border-line bg-surface text-ink hover:bg-surface-2")}>
              {busy === o.status ? <Spinner /> : <o.icon className="h-5 w-5" />}
              {rsvpLabel(o.status, locale)}
            </button>
          );
        })}
      </div>

      {waiting ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-control bg-warn/10 px-3 py-2.5" role="status">
          <Hourglass className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
          <p className="text-sm text-ink-2">{position ? t("club.wait.position", { n: position }) : t("club.wait.msg.joined")}</p>
        </div>
      ) : tooMany ? (
        <div className="mt-3 rounded-control bg-warn/10 px-3 py-2.5">
          <p className="text-sm text-ink-2">{t(yesBlocked ? "club.wait.full" : "club.wait.tooFew")}</p>
          {status === "YES" ? null : <Button type="button" className="mt-2.5 w-full" disabled={pending} onClick={() => save("WAIT")}>{busy === "WAIT" ? <Spinner /> : <Hourglass className="h-4 w-4" aria-hidden />} {t("club.wait.join")}</Button>}
        </div>
      ) : freeForMe !== null && freeForMe <= 5 && status !== "YES" ? (
        <p className="mt-3 text-sm text-ink-3">{tPlural(t, "money.events.rsvp.seatsLeft", freeForMe)}</p>
      ) : null}

      {status !== "NO" ? (
        showExtras ? (
          <div className="mt-4 space-y-3 border-t border-line pt-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{t("money.events.rsvp.guests")}</p>
                <p className="text-xs text-ink-3">{t("money.events.rsvp.guestsHint")}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" className="h-11 w-11 px-0" aria-label={t("money.events.rsvp.less")} disabled={guests <= 0} onClick={() => setGuests((g) => Math.max(0, g - 1))}><Minus className="h-4 w-4" /></Button>
                <span className="w-6 text-center text-lg font-semibold tabular-nums" aria-live="polite">{guests}</span>
                <Button type="button" variant="secondary" size="sm" className="h-11 w-11 px-0" aria-label={t("money.events.rsvp.more")} disabled={guests >= MAX_GUESTS} onClick={() => setGuests((g) => Math.min(MAX_GUESTS, g + 1))}><Plus className="h-4 w-4" /></Button>
              </div>
            </div>
            <div>
              <label htmlFor={`note-${eventId}`} className="text-sm font-medium">{t("money.events.rsvp.note")}</label>
              <Input id={`note-${eventId}`} value={note} maxLength={191} onChange={(e) => setNote(e.target.value)} placeholder={t("money.events.rsvp.notePlaceholder")} className="mt-1" />
              <p className="mt-1 text-xs text-ink-3">{t("money.events.rsvp.noteVisible")}</p>
            </div>
            <Button type="button" className="w-full" disabled={pending || (!status && tooMany)} onClick={() => save(status ?? "YES")}>
              {pending ? <Spinner /> : null} {status ? t("money.common.saveChanges") : t("money.events.rsvp.accept")}
            </Button>
          </div>
        ) : (
          <button type="button" onClick={() => setShowExtras(true)} className="mt-3 text-sm font-medium text-ink-2 underline underline-offset-2 hover:text-ink">
            {t("money.events.rsvp.addExtras")}
          </button>
        )
      ) : null}

      {msg ? <div className="mt-3"><Alert tone={msg.ok ? "ok" : "error"}>{msg.text}</Alert></div> : null}
    </Card>
  );
}
