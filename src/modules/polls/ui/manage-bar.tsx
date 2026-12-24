"use client";

import { BellRing, Lock, LockOpen, Pencil, Trash2 } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { ActionButton } from "@/components/ui/action-button";
import { useT } from "@/components/locale";
import { deletePollAction, remindPollAction, setPollClosedAction } from "../actions";

export function PollManageBar({ pollId, closed, missing }: { pollId: string; closed: boolean; missing: number }) {
  const t = useT();
  return (
    <div className="flex flex-wrap gap-2">
      {!closed && missing > 0 ? (
        <ActionButton variant="secondary" action={() => remindPollAction(pollId)} confirm={{ title: t("club.poll.remindAsk"), message: t(`club.poll.remindText.${missing === 1 ? "one" : "other"}`, { n: missing }), confirmLabel: t("club.poll.remind"), cancelLabel: t("misc.events.back") }}>
          <BellRing className="h-4 w-4" aria-hidden /> {t("club.poll.remind")}
        </ActionButton>
      ) : null}
      <ActionButton variant="secondary" action={() => setPollClosedAction(pollId, !closed)} refresh>
        {closed ? <LockOpen className="h-4 w-4" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />} {t(closed ? "club.poll.reopen" : "club.poll.close")}
      </ActionButton>
      <LinkButton variant="secondary" href={`/events/polls/${pollId}/edit`}><Pencil className="h-4 w-4" aria-hidden /> {t("club.poll.edit")}</LinkButton>
      <ActionButton variant="ghost" className="text-danger" action={() => deletePollAction(pollId)} confirm={{ title: t("club.poll.deleteAsk"), message: t("club.poll.deleteText"), tone: "danger", confirmLabel: t("club.poll.delete"), cancelLabel: t("misc.events.back") }}>
        <Trash2 className="h-4 w-4" aria-hidden /> {t("club.poll.delete")}
      </ActionButton>
    </div>
  );
}
