"use client";

import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { deletePriceRuleAction, movePriceRuleAction, setPriceRuleActiveAction } from "@/modules/bookings/price-rule-actions";
import { useT } from "@/components/locale";
import { Badge, Card, LinkButton } from "@/components/ui";
import { ActionButton } from "@/components/ui/action-button";
import { cn } from "@/lib/utils";

export type PriceRuleRow = { id: string; name: string; isActive: boolean; description: string };

/** Preisregeln in der Reihenfolge ihrer Prüfung, mit Reihenfolge, Ein/Aus und Löschen. */
export function PriceRuleList({ rules }: { rules: PriceRuleRow[] }) {
  const t = useT();
  return (
    <Card className="animate-rise divide-y divide-line overflow-hidden">
      {rules.map((r, i) => (
        <div key={r.id} className="px-4 py-3">
          <div className="flex items-start gap-3">
            <span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold tabular-nums", !r.isActive && "opacity-50")} aria-hidden>{i + 1}</span>
            <div className={cn("min-w-0 flex-1", !r.isActive && "text-ink-3")}>
              <div className="flex flex-wrap items-center gap-1.5 font-medium break-words">{r.name}{r.isActive ? null : <Badge tone="outline">{t("bookings.rules.off")}</Badge>}</div>
              <div className="text-sm text-ink-3 break-words">{r.description}</div>
            </div>
            <div className="flex shrink-0">
              <ActionButton variant="ghost" pendingText="" className="w-11 px-0 text-ink-3" disabled={i === 0} aria-label={t("bookings.rules.moveUp", { name: r.name })} action={() => movePriceRuleAction(r.id, "up")}><ArrowUp className="h-4 w-4" /></ActionButton>
              <ActionButton variant="ghost" pendingText="" className="w-11 px-0 text-ink-3" disabled={i === rules.length - 1} aria-label={t("bookings.rules.moveDown", { name: r.name })} action={() => movePriceRuleAction(r.id, "down")}><ArrowDown className="h-4 w-4" /></ActionButton>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <LinkButton href={`/admin/bookings/prices/${r.id}`} variant="secondary" className="px-3.5"><Pencil className="h-4 w-4" /> {t("bookings.rules.edit")}</LinkButton>
            <ActionButton variant="secondary" className="px-3.5" action={() => setPriceRuleActiveAction(r.id, !r.isActive)}>{t(r.isActive ? "bookings.rules.turnOff" : "bookings.rules.turnOn")}</ActionButton>
            <ActionButton variant="ghost" pendingText="" className="w-11 px-0 text-ink-3" aria-label={t("bookings.rules.delete")}
              confirm={{ title: t("bookings.rules.deleteTitle", { name: r.name }), message: t("bookings.rules.deleteText"), tone: "danger", confirmLabel: t("bookings.rules.delete"), cancelLabel: t("bookings.common.cancel") }}
              action={() => deletePriceRuleAction(r.id)}><Trash2 className="h-4 w-4" /></ActionButton>
          </div>
        </div>
      ))}
    </Card>
  );
}
