import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { getTenantLocale } from "@/lib/i18n";
import { todayZurich } from "@/lib/time";
import { findDuplicate, indexExisting, nameKey, type DuplicateReason } from "./import";
import { dateOnly, placeholderEmail, toDbDate } from "./types";

/** cuid-ähnlich: Buchstabe + Zeitanteil + Zufall (für Platzhalter-E-Mail und ID identisch). */
export function newUserId() {
  return `c${Date.now().toString(36)}${randomBytes(8).toString("hex")}`;
}

export type NewMember = {
  name: string; email: string; phone: string | null; birthDate: string | null; street: string | null; zip: string | null; city: string | null;
  memberNumber: string | null; joinedAt: string | null; feeCategoryId: string | null; status: string;
};

export type SimilarMember = { membershipId: string; name: string; reason: DuplicateReason };

/**
 * Gibt es diese Person schon im Verein? Wie beim Import über E-Mail, Mitgliedernummer oder Name mit Geburtsdatum,
 * hier zusätzlich beim gleichen Namen, ausser die Geburtsdaten sind verschieden (Vater und Sohn).
 */
export async function findSimilarMember(tenantId: string, m: Pick<NewMember, "name" | "email" | "birthDate" | "memberNumber">): Promise<SimilarMember | null> {
  const rows = await db.membership.findMany({
    where: { tenantId, status: { not: "PENDING" }, user: { deletedAt: null } },
    select: { id: true, userId: true, memberNumber: true, user: { select: { name: true, email: true, birthDate: true } } },
  });
  const index = indexExisting(rows.map((r) => ({ membershipId: r.id, userId: r.userId, name: r.user.name, email: r.user.email, birthDate: dateOnly(r.user.birthDate), memberNumber: r.memberNumber })));
  const record = {
    name: m.name, email: m.email || null, phone: null, street: null, zip: null, city: null, birthDate: m.birthDate, joinedAt: null, leftAt: null,
    memberNumber: m.memberNumber, licenseNumber: null, status: null, category: null, note: null,
  };
  const hit = findDuplicate(record, index);
  if (hit) return { membershipId: hit.membershipId, name: hit.name, reason: hit.reason };
  const same = index.byName.get(nameKey(m.name))?.find((x) => !(x.birthDate && m.birthDate && x.birthDate !== m.birthDate));
  return same ? { membershipId: same.membershipId, name: same.name, reason: "name" } : null;
}

/** Legt Konto (ohne Passwort) und Mitgliedschaft an. Ohne E-Mail mit Platzhalter-Adresse: verrechenbar, aber ohne Anmeldung. */
export async function createMember(tenantId: string, m: NewMember): Promise<{ userId: string; membershipId: string }> {
  const id = newUserId();
  const locale = await getTenantLocale(tenantId);
  const membership = await db.$transaction(async (tx) => {
    await tx.user.create({
      data: {
        id, email: m.email || placeholderEmail(id), name: m.name, passwordHash: "", passwordSetAt: null, locale,
        phone: m.phone, birthDate: toDbDate(m.birthDate), street: m.street, zip: m.zip, city: m.city,
      },
    });
    return tx.membership.create({
      data: { userId: id, tenantId, role: "MEMBER", status: m.status, memberNumber: m.memberNumber, feeCategoryId: m.feeCategoryId, joinedAt: toDbDate(m.joinedAt ?? todayZurich()) },
      select: { id: true },
    });
  });
  return { userId: id, membershipId: membership.id };
}

/** Höchste rein numerische Mitgliedernummer, als Hinweis im Formular. */
export async function highestMemberNumber(tenantId: string): Promise<number | null> {
  const rows = await db.membership.findMany({ where: { tenantId, memberNumber: { not: null } }, select: { memberNumber: true } });
  const nums = rows.map((r) => r.memberNumber!.trim()).filter((n) => /^\d{1,9}$/.test(n)).map(Number);
  return nums.length ? nums.reduce((a, b) => Math.max(a, b), 0) : null;
}
