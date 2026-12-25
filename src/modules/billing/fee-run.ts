import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getTenantLocale } from "@/lib/i18n";
import { isPlaceholderEmail } from "@/modules/members/types";
import { HOUSEHOLD_INVOICE_RE } from "@/modules/members/types";
import { applyFeeRules, NO_FEE_RULES, type FeeRules } from "./fee-rules";
import { deriveHouseholdMembers, householdCoverage, planFeeInvoices, type FeeCandidate, type FeeCandidateInvoice, type FeeHousehold, type FeeSnapshot } from "./fee-run-plan";

export type { FeeSnapshot } from "./fee-run-plan";

type Client = typeof db | Prisma.TransactionClient;

const invoiceSelect = { id: true, categoryName: true, number: true, issuedAt: true } as const;

/**
 * Welche Mitgliedschaften eine Haushaltsrechnung enthält, steht in der Tabelle FeeInvoiceMember
 * (geschrieben in derselben Transaktion wie die Rechnung, siehe createInvoicesLocked). Zusätzlich
 * bleibt ein lesbarer Protokolleintrag pro Mitgliedschaft (entityId = Rechnung, Mitgliedschaft am
 * Ende von `detail`): Rechnungen aus der Zeit vor der Tabelle werden darüber erkannt.
 */
export const HOUSEHOLD_MEMBER_ACTION = "billing.invoice.household-member";
const SEP = " · ";

export function householdMemberAuditRows(tenantId: string, invoice: { id: string; number: string }, covers: NonNullable<FeeSnapshot["covers"]>, actor?: { id: string; name: string } | null) {
  return covers.map((c) => ({
    tenantId, actorId: actor?.id ?? null, actorName: actor?.name ?? null, action: HOUSEHOLD_MEMBER_ACTION, entity: "FeeInvoice", entityId: invoice.id,
    detail: `${invoice.number}${SEP}${c.name.replaceAll(SEP, " ")}${SEP}${c.membershipId}`,
  }));
}

/** Zeilen für FeeInvoiceMember (eine pro enthaltener Mitgliedschaft). */
export function householdMemberRows(tenantId: string, invoiceId: string, membershipIds: string[]) {
  return [...new Set(membershipIds)].map((membershipId) => ({ tenantId, invoiceId, membershipId }));
}

/** Festgehaltene Mitglieder je Haushaltsrechnung: Tabelle, für ältere Rechnungen das Protokoll. */
async function recordedHouseholdMembers(client: Client, tenantId: string, invoices: Array<{ id: string; issuedAt?: Date }>) {
  const byInvoice = new Map<string, string[]>();
  if (!invoices.length) return byInvoice;
  const rows = await client.feeInvoiceMember.findMany({ where: { tenantId, invoiceId: { in: invoices.map((i) => i.id) } }, select: { invoiceId: true, membershipId: true } });
  for (const r of rows) byInvoice.set(r.invoiceId, [...(byInvoice.get(r.invoiceId) ?? []), r.membershipId]);
  const missing = invoices.filter((i) => !byInvoice.has(i.id));
  if (missing.length) {
    // Protokolleinträge entstehen zusammen mit der Rechnung; ab dem frühesten Rechnungsdatum suchen (Index tenantId+createdAt).
    const from = missing.reduce<Date | null>((min, i) => (i.issuedAt && (!min || i.issuedAt < min) ? i.issuedAt : min), null);
    const logs = await client.auditLog.findMany({
      where: { tenantId, action: HOUSEHOLD_MEMBER_ACTION, entity: "FeeInvoice", entityId: { in: missing.map((i) => i.id) }, ...(from ? { createdAt: { gte: new Date(from.getTime() - 60_000) } } : {}) },
      select: { entityId: true, detail: true },
    });
    for (const r of logs) {
      const membershipId = r.detail?.split(SEP).pop();
      if (!r.entityId || !membershipId) continue;
      byInvoice.set(r.entityId, [...(byInvoice.get(r.entityId) ?? []), membershipId]);
    }
  }
  return byInvoice;
}

/** Ergänzt Haushaltsrechnungen um die festgehaltenen Mitgliedschaften (`members`). */
async function withHouseholdMembers<T extends FeeCandidateInvoice & { id: string }>(client: Client, tenantId: string, lists: T[][]): Promise<Array<Array<T & { members: string[] | null }>>> {
  const hh = lists.flat().filter((i) => HOUSEHOLD_INVOICE_RE.test(i.categoryName));
  const byInvoice = await recordedHouseholdMembers(client, tenantId, hh);
  return lists.map((l) => l.map((i) => ({ ...i, members: byInvoice.get(i.id) ?? null })));
}

/**
 * Haushaltsrechnungen eines Jahres ohne Zeilen in FeeInvoiceMember einmalig nachtragen: aus dem
 * Protokoll (genau) oder, für ganz alte Rechnungen, aus der Schätzung über Haushalt und Erfassungsdatum,
 * sofern die Anzahl zur Bezeichnung «(n Mitglieder)» passt. Idempotent (skipDuplicates); läuft im
 * Jahreslauf innerhalb der Sperre, damit die Abdeckung danach nicht mehr von der Schätzung abhängt.
 */
export async function backfillHouseholdInvoiceMembers(client: Client, tenantId: string, year: number) {
  const invoices = await client.feeInvoice.findMany({
    where: { tenantId, year, status: { not: "CANCELLED" }, members: { none: {} } },
    select: { id: true, membershipId: true, categoryName: true, issuedAt: true },
  });
  const hh = invoices.filter((i) => HOUSEHOLD_INVOICE_RE.test(i.categoryName));
  if (!hh.length) return 0;
  const fromLog = await recordedHouseholdMembers(client, tenantId, hh);
  const needsGuess = hh.filter((i) => !fromLog.has(i.id));
  let list: Array<{ membershipId: string; householdId: string | null; createdAt: Date; invoices: Array<{ categoryName: string }> }> = [];
  if (needsGuess.length) {
    const ms = await client.membership.findMany({
      where: { tenantId },
      select: { id: true, householdId: true, createdAt: true, feeInvoices: { where: { year, status: { not: "CANCELLED" } }, select: { categoryName: true } } },
    });
    list = ms.map((m) => ({ membershipId: m.id, householdId: m.householdId, createdAt: m.createdAt, invoices: m.feeInvoices }));
  }
  const existing = new Set(list.map((m) => m.membershipId));
  const data = hh.flatMap((i) => {
    const ids = fromLog.get(i.id) ?? deriveHouseholdMembers(i, list) ?? [];
    // Nur Mitgliedschaften, die es noch gibt (Fremdschlüssel); aus dem Protokoll ungeprüft → unten gefiltert.
    return householdMemberRows(tenantId, i.id, ids);
  });
  if (!data.length) return 0;
  const alive = needsGuess.length
    ? existing
    : new Set((await client.membership.findMany({ where: { tenantId, id: { in: [...new Set(data.map((d) => d.membershipId))] } }, select: { id: true } })).map((m) => m.id));
  const rows = data.filter((d) => alive.has(d.membershipId));
  if (!rows.length) return 0;
  const res = await client.feeInvoiceMember.createMany({ data: rows, skipDuplicates: true });
  return res.count;
}

/** Mitgliedschaften mit ihren Rechnungen (inkl. festgehaltener Haushaltsmitglieder) eines Jahres. */
export async function withInvoiceMembers<M extends { feeInvoices: Array<FeeCandidateInvoice & { id: string }> }>(client: Client, tenantId: string, members: M[]) {
  const lists = await withHouseholdMembers(client, tenantId, members.map((m) => m.feeInvoices));
  return members.map((m, i) => ({ ...m, feeInvoices: lists[i]! as Array<M["feeInvoices"][number] & { members: string[] | null }> }));
}

type LoadOptions = {
  /** Diese Rechnung so behandeln, als gäbe es sie nicht (neu berechnen). */
  ignoreInvoiceId?: string;
  /** Ausgetretene, die trotzdem mitgerechnet werden. */
  include?: ReadonlySet<string>;
};

/** Alle Mitgliedschaften (auch ausgetretene) als Kandidaten, Beitragsregeln bereits angewendet, plus Haushalte. */
export async function loadFeeCandidates(client: Client, tenantId: string, year: number, opts: LoadOptions = {}): Promise<{ candidates: FeeCandidate[]; households: FeeHousehold[]; rules: FeeRules; currency: string }> {
  const [rawMembers, households, profile] = await Promise.all([
    client.membership.findMany({
      where: { tenantId },
      select: {
        id: true, userId: true, status: true, householdId: true, feeCategoryId: true, feeAmountOverrideCents: true, createdAt: true, joinedAt: true, leftAt: true,
        user: { select: { name: true, email: true, street: true, zip: true, city: true } },
        feeCategory: { select: { name: true, amountCents: true } },
        feeInvoices: { where: { year, status: { not: "CANCELLED" }, ...(opts.ignoreInvoiceId ? { id: { not: opts.ignoreInvoiceId } } : {}) }, select: invoiceSelect },
      },
    }),
    client.household.findMany({ where: { tenantId }, select: { id: true, name: true, payerUserId: true } }),
    client.billingProfile.findUnique({ where: { tenantId }, select: { currency: true, familyDiscountPercent: true, familyDiscountFrom: true, familyMaxCents: true, proRataJoin: true, proRataLeave: true } }),
  ]);
  const members = await withInvoiceMembers(client, tenantId, rawMembers);
  const candidates: FeeCandidate[] = members.map((m) => ({
    membershipId: m.id,
    userId: m.userId,
    name: m.user.name,
    // Platzhalter-Adressen (Mitglieder ohne E-Mail) nicht auf die Rechnung übernehmen
    email: isPlaceholderEmail(m.user.email) ? "" : m.user.email,
    address: [m.user.street, [m.user.zip, m.user.city].filter(Boolean).join(" ")].filter(Boolean).join("\n") || null,
    status: m.status,
    categoryId: m.feeCategoryId,
    categoryName: m.feeCategory?.name ?? null,
    amountCents: m.feeAmountOverrideCents ?? m.feeCategory?.amountCents ?? null,
    householdId: m.householdId,
    createdAt: m.createdAt,
    joinedAt: m.joinedAt,
    leftAt: m.leftAt,
    invoices: m.feeInvoices,
  }));
  const { currency = "CHF", ...rules } = profile ?? NO_FEE_RULES as FeeRules & { currency?: string };
  return { candidates: applyFeeRules(candidates, rules, year, opts.include), households, rules, currency };
}

/**
 * Mitglieder (bzw. Haushalte) mit Beitrag, die in diesem Jahr noch keine Rechnung haben.
 * Läuft innerhalb der Transaktion mit gesperrtem Jahreslauf (createInvoicesLocked).
 */
export async function feeInvoicesToCreate(tx: Prisma.TransactionClient, tenantId: string, year: number, combineHouseholds: boolean): Promise<FeeSnapshot[]> {
  const [{ candidates, households, currency }, locale] = await Promise.all([loadFeeCandidates(tx, tenantId, year), getTenantLocale(tenantId)]);
  return planFeeInvoices(candidates, combineHouseholds ? households : [], combineHouseholds, locale, { currency });
}

/** Rechnung für eine einzelne Mitgliedschaft nach denselben Regeln wie im Jahreslauf (auch für Ausgetretene). */
export async function singleFeeInvoice(client: Client, tenantId: string, membershipId: string, year: number): Promise<FeeSnapshot[]> {
  const only = new Set([membershipId]);
  const [{ candidates, currency }, locale] = await Promise.all([loadFeeCandidates(client, tenantId, year, { include: only }), getTenantLocale(tenantId)]);
  return planFeeInvoices(candidates, [], false, locale, { only, include: only, currency });
}

/**
 * Was diese Rechnung nach heutigem Stand wäre (Austritt, neue Kategorie, geänderte Regeln), ohne etwas zu ändern.
 * null = lässt sich nicht berechnen: storniert, keine Beitragsrechnung oder alte Familienrechnung ohne festgehaltene Mitglieder.
 */
export async function feeInvoiceToday(client: Client, tenantId: string, inv: { id: string; status: string; year: number; runId: string | null; membershipId: string | null; categoryName: string; issuedAt: Date }): Promise<{ plan: FeeSnapshot[]; totalCents: number; /** Beitrag wegen Ein- oder Austritt gekürzt */ partial: boolean } | null> {
  if (inv.status === "CANCELLED" || !inv.runId || !inv.membershipId) return null;
  const household = HOUSEHOLD_INVOICE_RE.test(inv.categoryName);
  const members = household ? (await recordedHouseholdMembers(client, tenantId, [inv])).get(inv.id) : [inv.membershipId];
  if (!members?.length) return null;
  const only = new Set(members);
  const [{ candidates, households, currency }, locale] = await Promise.all([loadFeeCandidates(client, tenantId, inv.year, { ignoreInvoiceId: inv.id, include: only }), getTenantLocale(tenantId)]);
  const plan = planFeeInvoices(candidates, households, household, locale, { only, include: only, currency });
  return { plan, totalCents: plan.reduce((s, p) => s + p.amountCents, 0), partial: candidates.some((c) => only.has(c.membershipId) && c.months !== undefined) };
}

/** Ausgetreten im Lauf des Jahres und schon verrechnet: Rechnung und heutiger Betrag, falls sie neu berechnet werden kann. */
export async function leaverInvoiceToday(tenantId: string, membershipId: string, year: number) {
  const inv = await db.feeInvoice.findFirst({
    where: { tenantId, year, status: "OPEN", paidCents: 0, runId: { not: null }, OR: [{ membershipId }, { members: { some: { membershipId } } }] },
    select: { id: true, status: true, year: true, runId: true, membershipId: true, categoryName: true, issuedAt: true, amountCents: true, currency: true },
  });
  const now = inv ? await feeInvoiceToday(db, tenantId, inv) : null;
  return inv && now && now.totalCents !== inv.amountCents ? { ...inv, todayCents: now.totalCents } : null;
}

/**
 * Deckt eine Haushaltsrechnung dieses Jahres die Mitgliedschaft bereits ab (Rechnung liegt bei einem
 * anderen Haushaltsmitglied)? Liefert die Rechnungsnummer oder null.
 */
export async function householdInvoiceCovering(client: Client, tenantId: string, membershipId: string, year: number): Promise<{ number: string | null } | null> {
  // Alle Mitgliedschaften des Vereins: die abdeckende Rechnung kann bei jemandem liegen, der den Haushalt verlassen hat.
  const members = await withInvoiceMembers(client, tenantId, await client.membership.findMany({
    where: { tenantId },
    select: { id: true, householdId: true, createdAt: true, feeInvoices: { where: { year, status: { not: "CANCELLED" } }, select: invoiceSelect } },
  }));
  return householdCoverage(members.map((x) => ({ membershipId: x.id, householdId: x.householdId, createdAt: x.createdAt, invoices: x.feeInvoices }))).get(membershipId) ?? null;
}
