import "server-only";
import { db } from "@/lib/db";
import { accessStatusWhere } from "@/lib/membership-access";
import { parseVotingStatuses } from "./rules";

export async function getAssemblyByEvent(tenantId: string, eventId: string) {
  return db.assembly.findFirst({
    where: { eventId, tenantId },
    include: {
      event: { select: { id: true, title: true, startsAt: true, endsAt: true, allDay: true, location: true, isCancelled: true } },
      items: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      attendees: { select: { id: true, userId: true, guestName: true, state: true, canVote: true, user: { select: { name: true } } } },
    },
  });
}
export type AssemblyFull = NonNullable<Awaited<ReturnType<typeof getAssemblyByEvent>>>;

export type AssemblyPerson = { userId: string; name: string; hint: string | null; memberVotes: boolean; state: "PRESENT" | "EXCUSED" | null; canVote: boolean; declined: boolean };

/** Alle Mitglieder mit Präsenz. Stimmrecht nach Mitgliederstatus, an der Versammlung einzeln änderbar. */
export async function listAssemblyPeople(a: AssemblyFull): Promise<AssemblyPerson[]> {
  const [members, rsvps] = await Promise.all([
    db.membership.findMany({ where: { tenantId: a.tenantId, status: accessStatusWhere(), user: { deletedAt: null } }, select: { userId: true, status: true, memberNumber: true, user: { select: { name: true } } }, orderBy: { user: { name: "asc" } } }),
    db.eventRsvp.findMany({ where: { eventId: a.eventId, status: "NO" }, select: { userId: true } }),
  ]);
  const voting = new Set(parseVotingStatuses(a.votingStatuses));
  const byUser = new Map(a.attendees.filter((x) => x.userId).map((x) => [x.userId!, x]));
  const declined = new Set(rsvps.map((r) => r.userId));
  return members.map((m) => {
    const x = byUser.get(m.userId);
    const memberVotes = voting.has(m.status);
    return {
      userId: m.userId, name: m.user.name, hint: m.memberNumber, memberVotes,
      state: x ? (x.state === "EXCUSED" ? "EXCUSED" : "PRESENT") : null, canVote: x ? x.canVote : memberVotes, declined: declined.has(m.userId),
    };
  });
}
