/**
 * Beitragsregeln eines Vereins: Familienrabatt, Höchstbetrag pro Familie und anteilige Beiträge bei
 * Ein- oder Austritt im Lauf des Jahres. Reine Rechnung ohne Datenbank.
 */
import { hasTenantAccess } from "@/lib/membership-access";
import { membershipMonthsInYear } from "@/modules/shifts/logic";
import { householdCoverage, type FeeCandidate } from "./fee-run-plan";

export type FeeRules = {
  familyDiscountPercent: number;
  /** Rabatt ab der so vielten Person im Haushalt (2 = alle ausser der Person mit dem höchsten Beitrag) */
  familyDiscountFrom: number;
  familyMaxCents: number | null;
  proRataJoin: boolean;
  proRataLeave: boolean;
};

export const NO_FEE_RULES: FeeRules = { familyDiscountPercent: 0, familyDiscountFrom: 2, familyMaxCents: null, proRataJoin: false, proRataLeave: false };

export const hasFamilyRule = (r: FeeRules) => r.familyDiscountPercent > 0 || r.familyMaxCents !== null;
export const hasFeeRules = (r: FeeRules) => hasFamilyRule(r) || r.proRataJoin || r.proRataLeave;

/** Auf 5 Rappen runden. */
export const round5 = (cents: number) => Math.round(cents / 5) * 5;

/**
 * Wendet die Regeln auf die Jahresbeiträge an. Zuerst wird nach Monaten gekürzt, dann kommt der Rabatt.
 * Die Reihenfolge im Haushalt richtet sich nach dem vollen Jahresbeitrag (der höchste zuerst) und zählt
 * auch bereits verrechnete Personen mit. So kommt immer dasselbe heraus, egal wer wann eine Rechnung erhält.
 * `include`: Ausgetretene, die trotzdem mitgerechnet werden (Rechnung neu berechnen).
 */
export function applyFeeRules(candidates: FeeCandidate[], rules: FeeRules, year: number, include?: ReadonlySet<string>): FeeCandidate[] {
  if (!hasFeeRules(rules)) return candidates;
  const covered = householdCoverage(candidates);
  const counts = (c: FeeCandidate) =>
    c.status !== "PENDING" && (hasTenantAccess(c.status) || !!include?.has(c.membershipId) || c.invoices.length > 0 || covered.has(c.membershipId));

  const out = new Map<string, FeeCandidate>();
  const families = new Map<string, FeeCandidate[]>();
  for (const c of candidates) {
    const full = c.amountCents;
    if (full === null || full <= 0) {
      out.set(c.membershipId, c);
      continue;
    }
    const months = membershipMonthsInYear(year, rules.proRataJoin ? c.joinedAt : null, rules.proRataLeave ? c.leftAt : null);
    out.set(c.membershipId, months >= 12 ? c : { ...c, months, amountCents: round5((full * months) / 12) });
    if (c.householdId && counts(c)) families.set(c.householdId, [...(families.get(c.householdId) ?? []), c]);
  }
  if (!hasFamilyRule(rules)) return candidates.map((c) => out.get(c.membershipId)!);

  for (const members of families.values()) {
    if (members.length < 2) continue;
    members.sort((a, b) => b.amountCents! - a.amountCents! || a.name.localeCompare(b.name, "de-CH") || a.membershipId.localeCompare(b.membershipId));
    let room = rules.familyMaxCents ?? Infinity;
    members.forEach((m, i) => {
      const cur = out.get(m.membershipId)!;
      const before = cur.amountCents!;
      const reduced = i + 1 >= rules.familyDiscountFrom ? round5((before * (100 - rules.familyDiscountPercent)) / 100) : before;
      const amountCents = Math.min(reduced, room);
      room -= amountCents;
      if (amountCents < before) out.set(m.membershipId, { ...cur, amountCents, discountCents: before - amountCents });
    });
  }
  return candidates.map((c) => out.get(c.membershipId)!);
}
