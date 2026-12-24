"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, Users } from "lucide-react";
import { Card, LinkButton } from "@/components/ui";
import { ActionButton } from "@/components/ui/action-button";
import { Switch } from "@/components/ui/controls";
import { toast } from "@/lib/ui-feedback";
import { useT } from "@/components/locale";
import { deleteContestAction, setContestPublishedAction } from "../actions";

export function ContestManage({ id, name, kind, published }: { id: string; name: string; kind: string; published: boolean }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Card className="space-y-4 p-4">
      <Switch checked={published} disabled={pending} label={t("club.contest.visible")} description={t(published ? "club.contest.visibleYes" : "club.contest.visibleNo")}
        onChange={(v) => start(async () => {
          try {
            const res = await setContestPublishedAction(id, v);
            if (res.ok) toast.success(res.message ?? "");
            else toast.error(res.error);
            router.refresh();
          } catch {
            toast.error(t("shell.ui.failed"));
          }
        })} />
      <div className="flex flex-wrap gap-2">
        <LinkButton href={`/championship/contests/${id}/setup`} variant="secondary"><Users className="h-4 w-4" aria-hidden /> {t(kind === "TEAM" ? "club.contest.teams" : "club.contest.entriesTitle")}</LinkButton>
        <LinkButton href={`/championship/contests/${id}/edit`} variant="secondary"><Pencil className="h-4 w-4" aria-hidden /> {t("club.contest.edit")}</LinkButton>
        <ActionButton variant="ghost" className="text-danger" action={() => deleteContestAction(id)} confirm={{ title: t("club.contest.deleteAsk", { name }), message: t("club.contest.deleteText"), tone: "danger", confirmLabel: t("club.contest.delete"), cancelLabel: t("misc.events.back") }}><Trash2 className="h-4 w-4" aria-hidden /> {t("club.contest.delete")}</ActionButton>
      </div>
    </Card>
  );
}
