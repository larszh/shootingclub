"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Banknote, CreditCard, RotateCcw, Undo2 } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { ActionButton } from "@/components/ui/action-button";
import { Spinner } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { confirmDialog, isNetworkError, toast } from "@/lib/ui-feedback";
import { payGuestAction, refundGuestAction, returnGuestCashAction, takeGuestCashAction } from "../guest-payment-actions";

export function PayGuestButton({ manageToken }: { manageToken: string }) {
  const t = useT();
  return (
    <ActionButton size="lg" className="w-full" action={() => payGuestAction(manageToken)} pendingText={t("club.gpay.starting")}>
      <CreditCard className="h-5 w-5" aria-hidden /> {t("club.gpay.pay")}
    </ActionButton>
  );
}

type RowProps = { guestId: string; name: string; amount: string };

export function TakeCashButton({ guestId, name, amount }: RowProps) {
  const t = useT();
  return (
    <ActionButton variant="secondary" aria-label={t("club.gpay.admin.cashAria", { name })} action={() => takeGuestCashAction(guestId)} refresh
      confirm={{ title: t("club.gpay.admin.cashAsk", { amount }), message: name, confirmLabel: t("club.gpay.admin.cash"), cancelLabel: t("misc.events.back") }}>
      <Banknote className="h-4 w-4" aria-hidden /> {t("club.gpay.admin.cash")}
    </ActionButton>
  );
}

/** `undo`: falsch erfasst. Sonst: zu viel Bezahltes bar zurückgegeben. */
export function ReturnCashButton({ guestId, name, amount, undo }: RowProps & { undo?: boolean }) {
  const t = useT();
  return (
    <ActionButton variant={undo ? "ghost" : "secondary"} aria-label={t(undo ? "club.gpay.admin.undoAria" : "club.gpay.admin.returnedAria", { name })} action={() => returnGuestCashAction(guestId)} refresh
      confirm={{ title: t(undo ? "club.gpay.admin.undoAsk" : "club.gpay.admin.returnedAsk", { amount }), message: undo ? t("club.gpay.admin.undoText") : name, confirmLabel: t(undo ? "club.gpay.admin.undo" : "club.gpay.admin.returned"), cancelLabel: t("misc.events.back") }}>
      {undo ? <Undo2 className="h-4 w-4" aria-hidden /> : <Banknote className="h-4 w-4" aria-hidden />} {t(undo ? "club.gpay.admin.undo" : "club.gpay.admin.returned")}
    </ActionButton>
  );
}

export function RefundGuestButton({ guestId, name, amount }: RowProps) {
  const t = useT();
  return (
    <ActionButton variant="secondary" aria-label={t("club.gpay.admin.refundAria", { name })} action={() => refundGuestAction(guestId)} refresh
      confirm={{ title: t("club.refund.ask", { amount }), message: `${name}. ${t("club.refund.askText")}`, tone: "danger", confirmLabel: t("club.gpay.admin.refund"), cancelLabel: t("misc.events.back") }}>
      <RotateCcw className="h-4 w-4" aria-hidden /> {t("club.gpay.admin.refund")}
    </ActionButton>
  );
}

/** Abgesagter Anlass: einer nach dem anderen, damit jede Anfrage kurz bleibt und ein Fehler die übrigen nicht aufhält. */
export function RefundAllButton({ guestIds, amount }: { guestIds: string[]; amount: string }) {
  const t = useT();
  const router = useRouter();
  const [at, setAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const n = guestIds.length;
  async function run() {
    if (!(await confirmDialog({ title: t("club.gpay.admin.allAsk", { amount, n }), message: t("club.refund.askText"), tone: "danger", confirmLabel: t("club.gpay.admin.refund"), cancelLabel: t("misc.events.back") }))) return;
    setError(null);
    const errors: string[] = [];
    for (const [i, id] of guestIds.entries()) {
      setAt(i + 1);
      try {
        const r = await refundGuestAction(id);
        if (!r.ok) errors.push(r.error);
      } catch (e) {
        errors.push(t(isNetworkError(e) ? "bookings.common.offline" : "bookings.common.failed"));
        if (isNetworkError(e)) break;
      }
    }
    setAt(null);
    if (errors.length) setError(t("club.gpay.admin.allPart", { n: errors.length, error: errors[0]! }));
    else toast.success(t("club.gpay.admin.allDone"));
    router.refresh();
  }
  return (
    <div className="space-y-2">
      <Button type="button" variant="secondary" disabled={at !== null} onClick={run}>
        {at !== null ? <><Spinner /> {t("club.gpay.admin.allRun", { i: at, n })}</> : <><RotateCcw className="h-4 w-4" aria-hidden /> {t("club.gpay.admin.all")}</>}
      </Button>
      {error ? <Alert>{error}</Alert> : null}
    </div>
  );
}
