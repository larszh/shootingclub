"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/locale";
import { useSyncEvents } from "@/lib/offline/hooks";
import { flushOutbox } from "@/lib/offline/outbox";
import { getSession, listConflicts, resolveConflict, type ConflictItem } from "@/lib/offline/store";
import { StageConflictCard } from "@/modules/scores/ui/stage-conflict";

/** Offene Konflikte im Sync-Panel: dieselbe Entscheidung wie auf der Durchgangsseite. */
export function SyncConflicts() {
  const locale = useLocale();
  const [items, setItems] = useState<ConflictItem[]>([]);

  const reload = useCallback(() => {
    void getSession()
      .then((s) => (s ? listConflicts(s.userId) : []))
      .then(setItems)
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  useSyncEvents(useCallback((ev) => { if (ev.type === "changed" || ev.type === "failed" || ev.type === "flushed") reload(); }, [reload]));

  return (
    <div className="mt-3 space-y-3">
      {items.map((c) => (
        <StageConflictCard key={c.op.key} title={[c.matchTitle, c.participantName, c.stage?.name].filter(Boolean).join(" · ")} stage={c.stage} mode={c.mode} stored={c.stored} mine={c.mine} locale={locale}
          onDecide={async (choice) => {
            await resolveConflict(c.op.key, choice);
            await flushOutbox({ force: true });
          }} />
      ))}
    </div>
  );
}
