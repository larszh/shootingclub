"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { useT } from "@/components/locale";
import { purgeTrashAction, restoreMatchAction } from "../trash-actions";

export function TrashButtons({ id, title }: { id: string; title: string }) {
  const t = useT();
  return (
    <div className="mt-3 flex gap-2">
      <ActionButton variant="secondary" className="flex-1" aria-label={`${t("club.trash.restore")}: ${title}`} action={() => restoreMatchAction(id)}>
        <RotateCcw className="h-4 w-4" aria-hidden /> {t("club.trash.restore")}
      </ActionButton>
      <ActionButton variant="ghost" className="w-11 shrink-0 px-0" aria-label={`${t("club.trash.purge")}: ${title}`} action={() => purgeTrashAction(id)} refresh
        confirm={{ title: t("club.trash.purgeAsk"), message: t("club.trash.purgeText"), tone: "danger", confirmLabel: t("club.trash.purge") }}>
        <Trash2 className="h-4 w-4" aria-hidden />
      </ActionButton>
    </div>
  );
}
