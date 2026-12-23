"use client";

import { FileDown } from "lucide-react";
import { useT } from "@/components/locale";
import { invoicePdfPath, type InvoiceKind } from "@/lib/pdf/attachment";
import { cn } from "@/lib/utils";

/**
 * Knopf «PDF»: lädt die Rechnung herunter. `id` wie bei der Druckansicht (Beitragsrechnung, Reservation
 * bzw. Munitionsbestellung). `tone="print"` für die hellen Druckseiten (ohne Farbthema).
 */
export function InvoicePdfLink({ kind, id, number, reminder, tone = "app", className }: { kind: InvoiceKind; id: string; number?: string; reminder?: boolean; tone?: "app" | "print"; className?: string }) {
  const t = useT();
  return (
    <a
      href={invoicePdfPath(kind, id, { reminder })}
      aria-label={number ? t("pdf.buttonAriaNumber", { number }) : t("pdf.buttonAria")}
      className={cn(
        "press inline-flex h-11 shrink-0 items-center justify-center gap-1.5 border font-medium",
        tone === "print" ? "rounded-xl border-neutral-300 bg-white px-4 text-sm text-neutral-900" : "rounded-control border-line px-3 text-xs",
        className,
      )}
    >
      <FileDown className="h-4 w-4" aria-hidden /> {t("pdf.button")}
    </a>
  );
}
