/**
 * Demo-Daten Welle G für den Seed (prisma/seed.ts): öffentliche Anmeldung, zwei Umfragen, ein
 * Gruppenwettkampf und ein Cup. Nur relative Imports, kein "server-only". Idempotent.
 */
import { randomBytes } from "node:crypto";
import type { PrismaClient } from "../../generated/prisma/client";
import { addDays, todayZurich, zurichToUtc } from "../../lib/time";
import { firstRound, roundCount, splitRounds } from "./bracket";

type Db = Pick<PrismaClient, "event" | "eventGuest" | "poll" | "contest" | "program">;
const day = (d: string) => new Date(`${d}T00:00:00Z`);

export async function seedDemoWaveG(db: Db, tenantId: string, userIds: string[]) {
  const today = todayZurich();
  const [author, second] = userIds;
  if (!author || !second) return;

  const event = await db.event.findFirst({ where: { tenantId, kind: "OBLIGATORY", isCancelled: false, startsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" }, select: { id: true, publicToken: true } });
  if (event && !event.publicToken) {
    await db.event.update({ where: { id: event.id }, data: { rsvpEnabled: true, publicSignup: true, publicToken: randomBytes(12).toString("base64url") } });
    // Ohne E-Mail: Der Demo-Verein verschickt so nie etwas an erfundene Adressen
    await db.eventGuest.create({ data: { tenantId, eventId: event.id, name: "Rita Beispiel", persons: 2, note: "Kommt mit ihrem Sohn", source: "CLUB", manageToken: randomBytes(24).toString("base64url") } });
  }

  if ((await db.poll.count({ where: { tenantId } })) === 0) {
    const dates = [14, 16, 21].map((n) => addDays(today, n));
    await db.poll.create({
      data: {
        tenantId, createdById: author, kind: "DATE", title: "Wann passt euch das Absenden?", description: "Wir treffen uns im Schützenhaus.", closesAt: zurichToUtc(addDays(today, 7), "20:00"),
        options: { create: dates.map((d, i) => ({ label: `${d} 19:00`, startsAt: zurichToUtc(d, "19:00"), sortOrder: i })) },
      },
    });
    const trip = await db.poll.create({
      data: { tenantId, createdById: author, title: "Wohin geht der Vereinsausflug?", multiple: true, options: { create: ["Bern", "Thunersee", "Luzern"].map((label, i) => ({ label, sortOrder: i })) } },
      include: { options: { orderBy: { sortOrder: "asc" } } },
    });
    await db.poll.update({ where: { id: trip.id }, data: { votes: { create: [{ optionId: trip.options[1]!.id, userId: author }, { optionId: trip.options[2]!.id, userId: author }] } } });
  }

  if ((await db.contest.count({ where: { tenantId } })) > 0) return;
  const program = await db.program.findFirst({ where: { tenantId: null, isArchived: false, matches: { some: { tenantId, status: "FINISHED" } } }, orderBy: { name: "asc" }, select: { id: true } });
  if (!program) return;
  const from = addDays(today, -90);
  const team = await db.contest.create({
    data: { tenantId, kind: "TEAM", name: "Gruppenmeisterschaft", programId: program.id, startsOn: day(from), endsOn: day(addDays(today, 60)), isPublished: true, teams: { create: [{ name: "Alte Garde", sortOrder: 0 }, { name: "Jungschützen", sortOrder: 1 }] } },
    include: { teams: { orderBy: { sortOrder: "asc" } } },
  });
  await db.contest.update({ where: { id: team.id }, data: { members: { create: userIds.slice(0, 4).map((userId, i) => ({ userId, teamId: team.teams[i % 2]!.id, sortOrder: i })) } } });

  const cup = await db.contest.create({
    data: {
      tenantId, kind: "CUP", name: "Vereinscup", thirdPlace: true, programId: program.id, startsOn: day(today), endsOn: day(addDays(today, 41)), isPublished: true,
      entries: { create: [...userIds.slice(0, 3).map((userId, i) => ({ userId, seed: i + 1 })), { guestName: "Hans Gast", seed: Math.min(userIds.length, 3) + 1 }] },
    },
    include: { entries: { orderBy: { seed: "asc" } } },
  });
  await db.contest.update({
    where: { id: cup.id },
    data: {
      rounds: { create: splitRounds(today, addDays(today, 41), roundCount(cup.entries.length)).map((r) => ({ round: r.round, startsOn: day(r.from), endsOn: day(r.to) })) },
      duels: { create: firstRound(cup.entries.map((e) => e.id)).map((d) => ({ round: 1, ...d })) },
    },
  });
}
