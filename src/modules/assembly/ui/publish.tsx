"use client";

import { useState } from "react";
import { EyeOff, Send } from "lucide-react";
import { Card } from "@/components/ui";
import { ActionButton } from "@/components/ui/action-button";
import { Switch } from "@/components/ui/controls";
import { useT } from "@/components/locale";
import { fail } from "@/lib/action-result";
import { publishAction } from "../actions";
import { saveAllMinutes } from "./minutes-editor";

/** Traktanden bzw. Protokoll für die Mitglieder freigeben oder zurückziehen. */
export function PublishCard({ assemblyId, what, since }: { assemblyId: string; what: "agenda" | "minutes"; since: string | null }) {
  const t = useT();
  const [tell, setTell] = useState(true);
  return (
    <Card className="mt-4 space-y-3 p-4">
      <div>
        <h3 className="font-medium">{since ? t(`club.gv.${what}.since`, { date: since }) : t(`club.gv.${what}.publish`)}</h3>
        <p className="mt-0.5 text-sm text-ink-2">{t(`club.gv.${what}.${since ? "sinceText" : "publishText"}`)}</p>
      </div>
      {since ? (
        <ActionButton variant="secondary" action={() => publishAction(assemblyId, what, false, false)}><EyeOff className="h-4 w-4" aria-hidden /> {t(`club.gv.${what}.withdraw`)}</ActionButton>
      ) : (
        <>
          <Switch checked={tell} onChange={setTell} label={t("club.gv.tell")} />
          <ActionButton action={async () => (what === "minutes" && !(await saveAllMinutes()) ? fail(t("club.gv.err.unsaved")) : publishAction(assemblyId, what, true, tell))}><Send className="h-4 w-4" aria-hidden /> {t(`club.gv.${what}.publish`)}</ActionButton>
        </>
      )}
    </Card>
  );
}
