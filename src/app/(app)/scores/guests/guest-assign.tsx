"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Undo2, UserCheck, UserPlus } from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, Field, Input, SectionTitle, Select } from "@/components/ui";
import { Spinner } from "@/components/ui/form";
import { useT } from "@/components/locale";
import type { ActionResult } from "@/lib/action-result";
import { confirmDialog, isNavigationError, isNetworkError, toast } from "@/lib/ui-feedback";
import { assignGuestAction, previewGuestAssignAction, undoGuestAssignAction, type GuestAssignPreview } from "@/modules/scores/guest-assign-actions";
import { guestNameKey } from "@/modules/scores/guest-assign";
import { tCount } from "@/modules/scores/ui/labels";

export type GuestItem = { id: string; matchId: string; date: string; program: string; total: string | null; isOfficial: boolean };
export type GuestGroup = {
  key: string;
  guest: string;
  /** Nur bei zugeordneten Gästen */
  member: string | null;
  /** false = Vorgabename wie «Gast»: nur einzeln zuordenbar */
  distinct: boolean;
  period: string;
  items: GuestItem[];
};
type Member = { id: string; name: string };

/** Server-Aktion mit einheitlicher Fehlerbehandlung ausführen. */
function useAction() {
  const t = useT();
  const [pending, start] = useTransition();
  const run = <T,>(fn: () => Promise<ActionResult<T>>, onOk: (data: T | undefined, message?: string) => void, onError: (msg: string) => void) =>
    start(async () => {
      try {
        const res = await fn();
        if (res.ok) onOk(res.data, res.message);
        else onError(res.error);
      } catch (e) {
        if (isNavigationError(e)) throw e;
        onError(t(isNetworkError(e) ? "shooting.common.noConnectionRetry" : "adm1.common.failed"));
      }
    });
  return { pending, run };
}

export function GuestAssign({ guests, assigned, members, initialQuery, canVerify, guestLimit, assignedLimit }: {
  guests: GuestGroup[];
  assigned: GuestGroup[];
  members: Member[];
  initialQuery: string;
  canVerify: boolean;
  guestLimit: number | null;
  assignedLimit: number | null;
}) {
  const t = useT();
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState<string | null>(null);
  const q = guestNameKey(query);
  const visible = q ? guests.filter((g) => guestNameKey(g.guest).includes(q)) : guests;

  return (
    <div>
      <SectionTitle>{t("exchange.guest.open")}</SectionTitle>
      {guests.length ? (
        <div className="space-y-2.5">
          {guests.length > 5 || initialQuery ? (
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("exchange.guest.search")} aria-label={t("exchange.guest.search")} />
          ) : null}
          {visible.map((g) => (
            <Card key={g.key} className="overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{g.guest}</div>
                  <div className="text-xs text-ink-3">{tCount(t, "exchange.guest.results", g.items.length)} · {g.period}</div>
                </div>
                {open === g.key ? null : (
                  <Button type="button" variant="secondary" onClick={() => setOpen(g.key)} aria-label={t("exchange.guest.assignTitle", { name: g.guest })}>
                    <UserPlus className="h-4 w-4" aria-hidden /> {t("exchange.guest.assign")}
                  </Button>
                )}
              </div>
              {open === g.key ? <AssignPanel group={g} members={members} onClose={() => setOpen(null)} /> : null}
            </Card>
          ))}
          {visible.length ? null : <p className="px-1 text-sm text-ink-3">{t("exchange.guest.noHit")}</p>}
          {guestLimit ? <p className="px-1 text-xs text-ink-3">{t("exchange.guest.truncated", { n: guestLimit })}</p> : null}
        </div>
      ) : (
        <EmptyState icon={<UserCheck className="h-5 w-5" />} title={t("exchange.guest.none")} text={t("exchange.guest.noneText")} />
      )}

      <SectionTitle>{t("exchange.guest.done")}</SectionTitle>
      {assigned.length ? (
        <div className="space-y-2.5">
          {assigned.map((g) => <AssignedCard key={g.key} group={g} canVerify={canVerify} />)}
          {assignedLimit ? <p className="px-1 text-xs text-ink-3">{t("exchange.guest.doneTruncated", { n: assignedLimit })}</p> : null}
        </div>
      ) : (
        <p className="px-1 text-sm text-ink-3">{t("exchange.guest.doneNone")}</p>
      )}
    </div>
  );
}

const ALL = "all";

function AssignPanel({ group, members, onClose }: { group: GuestGroup; members: Member[]; onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const { pending, run } = useAction();
  const [error, setError] = useState<string | null>(null);
  /** "all" oder die ID eines einzelnen Resultats */
  const [choice, setChoice] = useState<string>(group.distinct && group.items.length > 1 ? ALL : group.items[0]!.id);
  const [member, setMember] = useState("");
  const [preview, setPreview] = useState<GuestAssignPreview | null>(null);

  // Jede Änderung macht die Vorschau ungültig
  const change = (fn: () => void) => {
    fn();
    setPreview(null);
    setError(null);
  };
  const check = () => {
    setError(null);
    run(
      () => previewGuestAssignAction({ participantId: choice === ALL ? group.items[0]!.id : choice, scope: choice === ALL ? "all" : "one", userId: member }),
      (data) => setPreview(data ?? null),
      setError,
    );
  };
  const confirm = () => {
    if (!preview) return;
    setError(null);
    run(
      () => assignGuestAction({ participantIds: preview.participantIds, userId: member }),
      (_, message) => {
        if (message) toast.success(message);
        onClose();
        router.refresh();
      },
      (msg) => {
        setError(msg);
        setPreview(null);
      },
    );
  };

  const option = (value: string, title: string, hint: string, extra?: React.ReactNode) => (
    <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-surface-2">
      <input type="radio" name={`scope-${group.key}`} value={value} checked={choice === value} disabled={pending} onChange={() => change(() => setChoice(value))} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-ink-3">{hint}</span>
      </span>
      {extra}
    </label>
  );

  return (
    <div className="space-y-3 border-t border-line p-4">
      {group.items.length > 1 ? (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink-2">{t("exchange.guest.scope")}</legend>
          <div className="max-h-72 divide-y divide-line overflow-y-auto rounded-control border border-line">
            {group.distinct ? option(ALL, t("exchange.guest.scope.all", { n: group.items.length }), t("exchange.guest.scope.allHint", { name: group.guest })) : null}
            {group.items.map((r) => option(r.id, r.date, r.total === null ? r.program : `${r.program} · ${r.total}`, r.isOfficial ? <Badge tone="accent">{t("exchange.guest.official")}</Badge> : null))}
          </div>
          {group.distinct ? null : <p className="mt-1.5 text-xs text-ink-3">{t("exchange.guest.placeholderNote", { name: group.guest })}</p>}
        </fieldset>
      ) : (
        <p className="text-sm text-ink-2">{[group.items[0]!.date, group.items[0]!.program, group.items[0]!.total].filter(Boolean).join(" · ")}</p>
      )}
      <Field label={t("exchange.guest.member")}>
        <Select name="member" value={member} disabled={pending} onChange={(e) => change(() => setMember(e.target.value))}>
          <option value="">{t("exchange.guest.chooseMember")}</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </Select>
      </Field>

      {preview ? <PreviewBox preview={preview} /> : null}
      {error ? <Alert>{error}</Alert> : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>{t("exchange.guest.close")}</Button>
        {preview?.participantIds.length ? (
          <Button type="button" className="flex-1" disabled={pending} onClick={confirm}>
            {pending ? <Spinner /> : <UserCheck className="h-4 w-4" aria-hidden />} {tCount(t, "exchange.guest.confirm", preview.participantIds.length)}
          </Button>
        ) : preview ? null : (
          <Button type="button" className="flex-1" disabled={pending || !member} onClick={check}>
            {pending ? <><Spinner /> {t("exchange.guest.checking")}</> : t("exchange.guest.check")}
          </Button>
        )}
      </div>
    </div>
  );
}

function PreviewBox({ preview }: { preview: GuestAssignPreview }) {
  const t = useT();
  const n = preview.participantIds.length;
  return (
    <div className="space-y-2">
      <Alert tone={n ? "info" : "warn"} title={n ? tCount(t, "exchange.guest.previewTitle", n, { guest: preview.guest, member: preview.member }) : t("exchange.guest.previewNone")}>
        {n ? (
          <>
            <p>{preview.period}</p>
            {n > 1 ? (
              <ul className="my-1 max-h-40 list-disc overflow-y-auto pl-5">
                {preview.results.map((r) => <li key={r.id}>{r.date} · {r.program}</li>)}
              </ul>
            ) : null}
            <p>{t("exchange.guest.previewHint")}</p>
          </>
        ) : null}
      </Alert>
      {preview.skipped.length ? (
        <Alert tone="warn" title={`${t("exchange.guest.skipped")} (${preview.skipped.length})`}>
          <ul className="max-h-40 list-disc overflow-y-auto pl-5">
            {preview.skipped.map((s) => <li key={s.id}>{s.date} · {s.program}: {t(`exchange.guest.skip.${s.reason}`)}</li>)}
          </ul>
        </Alert>
      ) : null}
    </div>
  );
}

function AssignedCard({ group, canVerify }: { group: GuestGroup; canVerify: boolean }) {
  const t = useT();
  const router = useRouter();
  const { pending, run } = useAction();
  const member = group.member ?? "?";

  const undo = async (items: GuestItem[]) => {
    const text = tCount(t, "exchange.guest.undoText", items.length, { guest: group.guest, member });
    const okay = await confirmDialog({
      title: t("exchange.guest.undoQ"),
      message: items.some((i) => i.isOfficial) ? `${text} ${t("exchange.guest.undoOfficial")}` : text,
      tone: "danger",
      confirmLabel: t("exchange.guest.undo"),
    });
    if (!okay) return;
    run(
      () => undoGuestAssignAction({ participantIds: items.map((i) => i.id) }),
      (_, message) => {
        if (message) toast.success(message);
        router.refresh();
      },
      (msg) => toast.error(msg),
    );
  };
  const locked = (i: GuestItem) => i.isOfficial && !canVerify;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="font-medium">{t("exchange.guest.doneRow", { guest: group.guest, member })}</div>
          <div className="text-xs text-ink-3">{tCount(t, "exchange.guest.results", group.items.length)} · {group.period}</div>
        </div>
        {group.items.length > 1 ? (
          <Button type="button" variant="ghost" disabled={pending || group.items.some(locked)} onClick={() => void undo(group.items)}><Undo2 className="h-4 w-4" aria-hidden /> {t("exchange.guest.undoAll")}</Button>
        ) : null}
      </div>
      <ul className="max-h-80 divide-y divide-line overflow-y-auto border-t border-line">
        {group.items.map((r) => (
          <li key={r.id} className="flex items-center gap-2 py-1 pr-2 pl-4">
            <Link href={`/scores/matches/${r.matchId}`} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center hover:underline">
              <span className="text-sm">{r.date}{r.total === null ? "" : ` · ${r.total}`}</span>
              <span className="truncate text-xs text-ink-3">{r.program}</span>
            </Link>
            {r.isOfficial ? <Badge tone="accent">{t("exchange.guest.official")}</Badge> : null}
            {locked(r) ? null : (
              <Button type="button" variant="ghost" disabled={pending} onClick={() => void undo([r])}><Undo2 className="h-4 w-4" aria-hidden /> {t("exchange.guest.undo")}</Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
