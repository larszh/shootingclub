"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, X } from "lucide-react";
import { Button, Card, Input, Select } from "@/components/ui";
import { Spinner } from "@/components/ui/form";
import { toast } from "@/lib/ui-feedback";
import { useT } from "@/components/locale";
import { saveTeamsAction } from "../actions";
import { MAX_TEAMS, MAX_TEAM_MEMBERS } from "../types";

type Person = { id: string; name: string };
type Team = { key: number; name: string; userIds: string[] };

export function TeamEditor({ contestId, members, initial }: { contestId: string; members: Person[]; initial: Array<{ name: string; userIds: string[] }> }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const next = useRef(1000);
  const [teams, setTeams] = useState<Team[]>(initial.length ? initial.map((x, key) => ({ ...x, key })) : [1, 2].map((n) => ({ key: n, name: t("club.contest.teamN", { n }), userIds: [] })));
  const nameOf = new Map(members.map((m) => [m.id, m.name]));
  const used = new Set(teams.flatMap((x) => x.userIds));
  const free = members.filter((m) => !used.has(m.id));
  const patch = (key: number, p: Partial<Team>) => setTeams((l) => l.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const save = () =>
    start(async () => {
      try {
        const res = await saveTeamsAction(contestId, teams.map(({ name, userIds }) => ({ name, userIds })));
        if (!res.ok) return void toast.error(res.error);
        toast.success(res.message ?? "");
        router.push(`/championship/contests/${contestId}`);
      } catch {
        toast.error(t("shell.ui.failed"));
      }
    });
  return (
    <div className="space-y-3">
      {teams.map((team, i) => (
        <Card key={team.key} className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <Input value={team.name} maxLength={80} onChange={(e) => patch(team.key, { name: e.target.value })} aria-label={t("club.contest.teamName", { n: i + 1 })} />
            <Button variant="ghost" className="w-11 shrink-0 px-0" aria-label={t("club.contest.teamRemove", { name: team.name })} onClick={() => setTeams((l) => l.filter((x) => x.key !== team.key))}><Trash2 className="h-4 w-4" aria-hidden /></Button>
          </div>
          {team.userIds.length ? (
            <ul className="divide-y divide-line">
              {team.userIds.map((u) => (
                <li key={u} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[15px]">{nameOf.get(u) ?? "–"}</span>
                  <Button variant="ghost" className="w-11 shrink-0 px-0" aria-label={t("club.contest.remove", { name: nameOf.get(u) ?? "–" })} onClick={() => patch(team.key, { userIds: team.userIds.filter((x) => x !== u) })}><X className="h-4 w-4" aria-hidden /></Button>
                </li>
              ))}
            </ul>
          ) : null}
          {team.userIds.length < MAX_TEAM_MEMBERS && free.length ? (
            <Select value="" onChange={(e) => e.target.value && patch(team.key, { userIds: [...team.userIds, e.target.value] })} aria-label={t("club.contest.addMemberTo", { name: team.name })}>
              <option value="">{t("club.contest.addMember")}</option>
              {free.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </Select>
          ) : null}
        </Card>
      ))}
      {teams.length < MAX_TEAMS ? <Button variant="secondary" className="w-full" onClick={() => setTeams((l) => [...l, { key: next.current++, name: t("club.contest.teamN", { n: l.length + 1 }), userIds: [] }])}><Plus className="h-4 w-4" aria-hidden /> {t("club.contest.addTeam")}</Button> : null}
      <Button size="lg" className="w-full" disabled={pending} onClick={save}>{pending ? <Spinner /> : null} {t("club.contest.saveTeams")}</Button>
    </div>
  );
}
