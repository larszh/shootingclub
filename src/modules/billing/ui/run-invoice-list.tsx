"use client";

import { confirmDialog } from "@/components/ui/dialog";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, CheckCheck, Search } from "lucide-react";
import { bulkMarkFeeInvoicesPaidAction, markRemindedAction } from "@/modules/billing/actions";
import { FEE_INVOICE_STATUS, feeOpenCents } from "@/modules/billing/types";
import { FeeInvoiceActions } from "@/modules/billing/ui/invoice-actions";
import { InvoicePdfLink } from "@/modules/billing/ui/pdf-link";
import { Alert, Badge, Button, Card, Input } from "@/components/ui";
import { Spinner } from "@/components/ui/form";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/i18n/core";
import { useLocale, useT } from "@/components/locale";

export type RunInvoiceDto = {
  id: string; memberName: string; number: string; categoryName: string; detail: string | null; amountCents: number; paidCents: number; currency: string; status: string;
  remindedAt: Date | null; paidAt: Date | null; reminders: number; overdue: boolean; note: string | null;
};

const STEP = 50;

export function RunInvoiceList({ invoices }: { invoices: RunInvoiceDto[] }) {
  const t = useT();
  const locale = useLocale();
  const d = (x: Date) => formatDate(x, locale);
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState(STEP);
  const q = query.trim().toLowerCase();
  const found = q ? invoices.filter((i) => i.memberName.toLowerCase().includes(q) || i.number.toLowerCase().includes(q)) : invoices;
  const openIds = found.filter((i) => i.status === "OPEN").map((i) => i.id);
  // Die Auswahl bleibt beim Suchen bestehen, so lassen sich mehrere Personen nacheinander anhaken.
  const chosen = invoices.filter((i) => i.status === "OPEN" && selected.has(i.id)).map((i) => i.id);
  const chosenTotal = invoices.filter((i) => chosen.includes(i.id)).reduce((a, i) => a + feeOpenCents(i), 0);
  const allChosen = openIds.length > 0 && openIds.every((id) => selected.has(id));

  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const toggleAll = () => setSelected((s) => {
    const n = new Set(s);
    for (const id of openIds) {
      if (allChosen) n.delete(id);
      else n.add(id);
    }
    return n;
  });

  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => start(async () => {
    const r = await fn();
    setMsg(r.ok ? { ok: true, text: r.message ?? t("adm1.common.done") } : { ok: false, text: r.error ?? t("adm1.common.error") });
    if (r.ok) {
      setSelected(new Set());
      router.refresh();
    }
  });

  return (
    <div>
      {invoices.length > 10 ? (
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <Input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setShow(STEP); }} placeholder={t("club.hub.searchInvoice")} aria-label={t("club.hub.searchInvoice")} className="pl-9" />
        </div>
      ) : null}
      {openIds.length ? (
        <label className="mb-2 flex items-center gap-3 px-1 text-sm text-ink-2 cursor-pointer min-h-11">
          <input type="checkbox" checked={allChosen} onChange={toggleAll} className="h-5 w-5 accent-[var(--ink)]" />
          {t("adm1.runlist.selectAllOpen", { n: openIds.length })}
        </label>
      ) : null}
      <Card className="animate-rise divide-y divide-line overflow-hidden">
        {found.slice(0, show).map((i) => {
          const st = FEE_INVOICE_STATUS[i.status]!;
          const isOpen = i.status === "OPEN";
          return (
            <div key={i.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 sm:flex-nowrap", selected.has(i.id) && "bg-surface-2")}>
              {isOpen ? (
                <input type="checkbox" checked={selected.has(i.id)} onChange={() => toggle(i.id)} className="h-5 w-5 shrink-0 accent-[var(--ink)]" aria-label={t("adm1.members.selectOne", { name: i.memberName })} />
              ) : <span className="w-5 shrink-0" />}
              <div className="min-w-0 flex-1">
                <Link href={`/billing/invoices/${i.id}/print`} target="_blank" className="block truncate font-medium hover:underline">{i.memberName}</Link>
                <div className="text-xs text-ink-3">
                  {i.number} · {i.categoryName}{i.detail ? ` · ${i.detail}` : ""}
                  {i.paidAt ? ` · ${t("adm1.inv.paidOn", { date: d(i.paidAt) })}` : ""}
                </div>
                {i.reminders > 0 || i.overdue ? (
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {i.overdue ? <span className="inline-flex items-center rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-medium text-danger">{t("adm1.inv.overdue")}</span> : null}
                    {i.reminders > 0 ? <Badge tone="warn">{t("adm1.inv.reminded", { n: i.reminders })}{i.remindedAt ? `, ${t("adm1.inv.lastOn", { date: d(i.remindedAt) })}` : ""}</Badge> : null}
                  </div>
                ) : null}
                {isOpen && i.paidCents ? <div className="mt-0.5 text-xs text-ink-2">{t("club.part.of", { paid: formatMoney(i.paidCents, i.currency), total: formatMoney(i.amountCents, i.currency) })}</div> : null}
                {i.note ? <div className="mt-0.5 text-xs text-ink-3 line-clamp-1">{i.note}</div> : null}
              </div>
              <div className="text-right shrink-0"><div className="font-semibold tabular-nums text-sm">{formatMoney(isOpen ? feeOpenCents(i) : i.amountCents, i.currency)}</div><Badge tone={st.tone}>{t(`money.status.${i.status}`)}</Badge></div>
              <div className="flex basis-full items-center justify-end gap-1 sm:basis-auto"><InvoicePdfLink kind="fee" id={i.id} number={i.number} /><FeeInvoiceActions id={i.id} status={i.status} hasParts={i.paidCents > 0} /></div>
            </div>
          );
        })}
        {found.length === 0 ? <p className="p-4 text-sm text-ink-3">{t("adm1.inv.noneInSelection")}</p> : null}
      </Card>
      {found.length > show ? (
        <div className="mt-3 flex justify-center">
          <Button type="button" variant="secondary" onClick={() => setShow((n) => n + STEP)}>{t("club.hub.showMoreOf", { n: found.length - show })}</Button>
        </div>
      ) : null}

      {msg ? <div className="mt-3"><Alert tone={msg.ok ? "ok" : "error"}>{msg.text}</Alert></div> : null}

      {chosen.length ? (
        <div className="sticky bottom-24 md:bottom-4 mt-4 animate-pop">
          <Card className="p-2.5 shadow-lg flex flex-wrap items-center gap-2">
            <span className="px-1.5 text-sm">{t("adm1.members.selected", { n: chosen.length })} · {formatMoney(chosenTotal, invoices[0]?.currency ?? "CHF")}</span>
            <div className="ml-auto flex gap-2">
              <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => run(() => markRemindedAction(chosen))}><BellRing className="h-4 w-4" /> {t("adm1.inv.markReminded")}</Button>
              <Button type="button" size="sm" disabled={pending} onClick={async () => { if ((await confirmDialog({ title: t(chosen.length === 1 ? "adm1.inv.markPaidTitle.one" : "adm1.inv.markPaidTitle.other", { n: chosen.length }), confirmLabel: t("adm1.inv.markPaid") }))) run(() => bulkMarkFeeInvoicesPaidAction(chosen)); }}>
                {pending ? <Spinner /> : <CheckCheck className="h-4 w-4" />} {t("adm1.inv.markPaid")}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
