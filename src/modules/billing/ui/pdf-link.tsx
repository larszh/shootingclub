"use client";

import { FileDown } from "lucide-react";
import { useT } from "@/components/locale";
import { invoicePdfPath, type InvoiceKind } from "@/lib/pdf/attachment";
import { cn } from "@/lib/utils";

/**
 * Knopf «PDF»: lädt die Rechnung herunter. `id` wie bei der Druckansicht (Beitragsrechnung, Reservation
 * bzw. Munitionsbestellung). `tone="print"` für die hellen Druckseiten (ohne Farbthema),
 * `tone="icon"` nur mit Symbol für schmale Listenzeilen.
 */
export function InvoicePdfLink({ kind, id, number, reminder, tone = "app", className }: { kind: InvoiceKind; id: string; number?: string; reminder?: boolean; tone?: "app" | "print" | "icon"; className?: string }) {
  const t = useT();
  return (
    <a
      href={invoicePdfPath(kind, id, { reminder })}
      aria-label={number ? t("pdf.buttonAriaNumber", { number }) : t("pdf.buttonAria")}
      className={cn(
        "press inline-flex h-11 shrink-0 items-center justify-center gap-1.5 font-medium",
        tone === "print" ? "rounded-xl border border-neutral-300 bg-white px-4 text-sm text-neutral-900" : tone === "icon" ? "w-11 rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink" : "rounded-control border border-line px-3 text-xs",
        className,
      )}
    >
      <FileDown className={tone === "icon" ? "h-5 w-5" : "h-4 w-4"} aria-hidden /> {tone === "icon" ? null : t("pdf.button")}
    </a>
  );
}
