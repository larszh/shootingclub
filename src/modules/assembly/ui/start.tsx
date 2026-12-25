"use client";

import { ListChecks } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { useT } from "@/components/locale";
import { startAssemblyAction } from "../actions";

export function StartAssemblyButtons({ eventId }: { eventId: string }) {
  const t = useT();
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <ActionButton action={() => startAssemblyAction(eventId, true)}><ListChecks className="h-4 w-4" aria-hidden /> {t("club.gv.start.template")}</ActionButton>
      <ActionButton variant="secondary" action={() => startAssemblyAction(eventId, false)}>{t("club.gv.start.empty")}</ActionButton>
    </div>
  );
}
