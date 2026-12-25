"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { recalculateFeeInvoiceAction } from "@/modules/billing/actions";
import { Alert, Button } from "@/components/ui";
import { confirmDialog, isNetworkError, toast } from "@/lib/ui-feedback";
import { useT } from "@/components/locale";

/** Ersetzt eine offene Rechnung durch eine neu berechnete und öffnet diese. `amount` null: nur stornieren. */
export function RecalculateButton({ invoiceId, number, amount }: { invoiceId: string; number: string; amount: string | null }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    const yes = await confirmDialog({
      title: t("club.fee.recalc.ask", { number }), message: amount === null ? t("club.fee.recalc.askZero") : t("club.fee.recalc.askText", { amount }),
      confirmLabel: t("club.fee.recalc.button"),
    });
    if (!yes) return;
    setErr(null);
    start(async () => {
      try {
        const r = await recalculateFeeInvoiceAction(invoiceId);
        if (!r.ok) return setErr(r.error);
        if (r.message) toast.success(r.message);
        if (r.data?.id) router.push(`/admin/billing/invoices/${r.data.id}`);
        else router.refresh();
      } catch (e) {
        setErr(t(isNetworkError(e) ? "bookings.common.offline" : "bookings.common.failed"));
      }
    });
  };
  return (
    <div className="space-y-2">
      <Button type="button" variant="secondary" disabled={pending} onClick={() => void run()}><RefreshCw className="h-4 w-4" /> {t("club.fee.recalc.button")}</Button>
      {err ? <Alert>{err}</Alert> : null}
    </div>
  );
}
