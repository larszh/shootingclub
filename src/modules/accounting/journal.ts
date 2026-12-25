import { zurichParts, zurichToUtc } from "@/lib/time";
import type { AccountKey, AccountPlan } from "./types";

/**
 * Journal (doppelte Buchhaltung) aus normalisierten Belegen. Rein, ohne DB.
 *
 * Regeln (Buchungssatz «Soll / Haben»):
 * - Rechnung ausgestellt (issuedAt): Debitoren / Ertragskonto
 * - Rechnung bezahlt (Bank, Schalter, paidAt): Bank / Debitoren
 * - Teilzahlung: Bank bzw. Kasse / Debitoren an ihrem Datum; am Bezahlt-Datum folgt nur noch der Rest.
 * - Online-Zahlung zur Rechnung: Bank / Debitoren am Zahlungsdatum, je Zahlung. Hat die Online-Zahlung die
 *   Rechnung auf «bezahlt» gesetzt (paidOnline), wird das Bezahlt-Datum nicht zusätzlich gebucht; ging
 *   das Geld doppelt ein (Bank und online), erscheinen beide Zahlungen.
 * - Rückerstattung: Ertragskonto / Bank (Ertrag und Geld zurück). Ist die Rechnung storniert, hat die
 *   Gegenbuchung den Ertrag schon aufgehoben; dann Debitoren / Bank (Guthaben ausbezahlt). Ebenso, wenn
 *   eine Rechnung doppelt bezahlt wurde: Die zweite Zahlung war nie Ertrag. Teilbeträge einzeln.
 * - Rechnung nach Ausstellung storniert (cancelledAt): Ertragskonto / Debitoren (Gegenbuchung)
 * - Online-Zahlung ohne Rechnung (Reservation direkt bezahlt): Bank / Ertragskonto,
 *   Rückerstattung: Ertragskonto / Bank
 * - Barzahlung ohne Rechnung (Reservation «Bar / vor Ort»): Kasse / Ertragskonto am Zahlungsdatum,
 *   Rückerstattung: Ertragskonto / Kasse
 * - Anlässe (Anmeldung ohne Konto): online Bank, bar Kasse / Ertrag Anlässe; Rückgabe umgekehrt
 * - Barverkäufe der Schützenstube (Einträge «bar»): eine Buchung pro Kalendertag Kasse / Ertrag
 *   Schützenstube (optional, `includeKioskCash`, Standard an)
 *
 * Storno- und Erstattungsdatum: aus den Spalten cancelledAt/refundedAt der Belege; ältere Belege ohne
 * Spalte (oder mit aus updatedAt nachgetragener Spalte) aus dem Protokoll (events.ts), sonst die letzte Änderung (reversalDate).
 *
 * Gebühren der Zahlungsanbieter werden nicht gebucht: die Anbieter melden sie nicht pro Zahlung.
 * Sie gehören anhand der Abrechnung des Anbieters von Hand auf feesExpenseAccount.
 *
 * Ertragskonto nach Art: Mitgliederbeitrag und Vereinsrechnung → feeAccount, Ersatzabgabe →
 * workFeeAccount, Schützenstube (Rechnungen und Barverkäufe) → kioskAccount,
 * Reservation → bookingAccount, Munition → ammoAccount, Anlass → eventAccount.
 *
 * Das Journal bildet den aktuellen Stand der Belege ab: Wird eine Zahlung zurückgesetzt, verschwindet
 * ihre Buchung auch aus früher exportierten Perioden. Deshalb nur abgeschlossene Perioden exportieren.
 */

export type RevenueKind = "fee" | "workfee" | "kiosk" | "booking" | "ammo" | "event";
export type DocSource = "FEE" | "BOOKING" | "AMMO" | "ONLINE" | "CASH" | "KIOSK";
export type EntryType = "issue" | "payment" | "reversal" | "refund";

export const REVENUE_ACCOUNT: Record<RevenueKind, AccountKey> = {
  fee: "feeAccount",
  workfee: "workFeeAccount",
  kiosk: "kioskAccount",
  booking: "bookingAccount",
  ammo: "ammoAccount",
  event: "eventAccount",
};

export const KIND_LABEL: Record<RevenueKind, string> = {
  fee: "Beitrag",
  workfee: "Ersatzabgabe",
  kiosk: "Schützenstube",
  booking: "Reservation",
  ammo: "Munition",
  event: "Anlass",
};

export const ENTRY_TYPE_LABEL: Record<EntryType, string> = {
  issue: "Rechnung",
  payment: "Zahlung",
  reversal: "Storno",
  refund: "Rückerstattung",
};

export const SOURCE_LABEL: Record<DocSource, string> = {
  FEE: "Beiträge & Abgaben",
  BOOKING: "Reservationen",
  AMMO: "Munition",
  ONLINE: "Online-Zahlungen",
  CASH: "Barzahlungen",
  KIOSK: "Schützenstube bar",
};

export type OnlinePayment = {
  id: string;
  provider: string;
  amountCents: number;
  currency: string;
  paidAt: Date;
  /** Gesetzt, wenn die Zahlung (von Hand) als erstattet vermerkt wurde: gilt für den Rest nach `refunds` */
  refundedAt: Date | null;
  /** Rückerstattungen über den Zahlungsanbieter, auch teilweise */
  refunds?: Array<{ amountCents: number; at: Date; /** Rechnung war noch offen: wieder geschuldet statt Ertrag zurück */ toDebtors?: boolean }>;
  /** Zu viel bezahlt (Rechnung war schon bezahlt): Rückerstattung gegen Debitoren statt Ertrag */
  surplus?: boolean;
};

/** Alle Rückerstattungen einer Zahlung: über den Anbieter und der von Hand vermerkte Rest. */
export function refundsOf(p: OnlinePayment): NonNullable<OnlinePayment["refunds"]> {
  const list = p.refunds ?? [];
  const rest = p.amountCents - list.reduce((a, r) => a + r.amountCents, 0);
  return p.refundedAt && rest > 0 ? [...list, { amountCents: rest, at: p.refundedAt }] : list;
}

export type InvoiceDoc = {
  type: "invoice";
  source: Exclude<DocSource, "ONLINE" | "CASH" | "KIOSK">;
  id: string;
  number: string;
  kind: RevenueKind;
  /** Kurzbeschreibung ohne Personendaten, z.B. «Mitgliederbeitrag 2026 Aktiv» */
  label: string;
  amountCents: number;
  currency: string;
  issuedAt: Date | null;
  status: "OPEN" | "PAID" | "CANCELLED";
  /** Bezahlt-Datum der Rechnung (Bank, Schalter oder online) */
  paidAt: Date | null;
  /** true, wenn eine der Online-Zahlungen die Rechnung bezahlt gesetzt hat (paidAt nicht doppelt buchen) */
  paidOnline: boolean;
  /** Rückerstattung einer nicht online bezahlten Rechnung (z.B. Reservation per Bank bezahlt, danach erstattet) */
  refundedAt: Date | null;
  cancelledAt: Date | null;
  onlinePayments: OnlinePayment[];
  /** Teilzahlungen. Online eingegangene stehen in onlinePayments und werden hier nur vom Rest abgezogen. */
  partPayments?: Array<{ amountCents: number; at: Date; method: string }>;
};

/** Zahlung ohne Rechnung: Reservation oder Anlass online bezahlt (ONLINE) oder bar vor Ort (CASH), Barverkäufe der Schützenstube (KIOSK). */
export type PaymentDoc = {
  type: "payment";
  source: "ONLINE" | "CASH" | "KIOSK";
  id: string;
  /** Belegnummer (Online-Zahlungen ohne Rechnung haben keine eigene Nummer) */
  number: string;
  kind: RevenueKind;
  label: string;
  payment: OnlinePayment;
};

export type JournalDocument = InvoiceDoc | PaymentDoc;

export type JournalEntry = {
  /** Kalendertag in Schweizer Zeit, YYYY-MM-DD */
  date: string;
  doc: string;
  text: string;
  debit: string;
  credit: string;
  amountCents: number;
  currency: string;
  source: DocSource;
  kind: RevenueKind;
  type: EntryType;
  docId: string;
};

const TYPE_ORDER: Record<EntryType, number> = { issue: 0, payment: 1, refund: 2, reversal: 3 };
const TEXT_MAX = 191;

/** Belegtext: Leerräume zusammenfassen, Tabs/Zeilenumbrüche entfernen, Länge begrenzen. */
export function cleanText(s: string, max = TEXT_MAX) {
  const printable = Array.from(s, (ch) => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? " " : ch)).join("");
  const t = printable.replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

export function providerLabel(p: string) {
  const map: Record<string, string> = { STRIPE: "Stripe", WORLDLINE: "Worldline", SUMUP: "SumUp", PAYREXX: "Payrexx" };
  return map[p.toUpperCase()] ?? p;
}

/** Art einer Beitragsrechnung: Ersatzabgabe an der Bezeichnung, Kiosk an der Verknüpfung mit Konsumationen. */
export function feeInvoiceKind(categoryName: string, isKiosk: boolean): RevenueKind {
  const name = categoryName.trim().toLowerCase();
  // Bezeichnung «Schützenstube …» als Rückfall: nach dem Freigeben einer stornierten Rechnung fehlt die Verknüpfung.
  if (isKiosk || name.startsWith("schützenstube")) return "kiosk";
  if (name.startsWith("ersatzabgabe")) return "workfee";
  return "fee";
}

const day = (d: Date) => zurichParts(d).dateStr;

/** Höchster Abstand zwischen Verbuchung der Online-Zahlung und Bezahlt-Datum der Rechnung (gleiche Transaktion). */
export const ONLINE_SETTLE_WINDOW_MS = 10 * 60_000;

/**
 * Hat eine Online-Zahlung die Rechnung bezahlt gesetzt? Beim Verbuchen setzt der Zahlungsdienst das
 * Bezahlt-Datum der Rechnung im selben Schritt; liegt es weit weg, wurde die Rechnung anders bezahlt.
 */
export function isPaidOnline(invoicePaidAt: Date | null, paymentSettledAt: Date[]) {
  if (!invoicePaidAt) return false;
  return paymentSettledAt.some((t) => Math.abs(t.getTime() - invoicePaidAt.getTime()) <= ONLINE_SETTLE_WINDOW_MS);
}

/** Spielraum zwischen Spalte und Protokolleintrag desselben Statuswechsels (Uhren App/Datenbank). */
export const REVERSAL_LOG_TOLERANCE_MS = 60_000;

/**
 * Datum einer Gegenbuchung (Storno, Rückerstattung): Spalte am Beleg, sonst der protokollierte
 * Statuswechsel (ältere Belege), sonst die letzte Änderung.
 * Liegt der Protokolleintrag deutlich vor der Spalte, wurde die Spalte nachträglich aus `updatedAt`
 * nachgetragen (Migration Wave D, ältere Belege mit späterer Bearbeitung): dann gilt das Protokoll.
 * Beim Statuswechsel wird die Spalte gesetzt und erst danach protokolliert (Protokoll ≥ Spalte).
 */
export function reversalDate(column: Date | null | undefined, logged: Date | null | undefined, fallback: Date): Date {
  if (column && logged && logged.getTime() < column.getTime() - REVERSAL_LOG_TOLERANCE_MS) return logged;
  return column ?? logged ?? fallback;
}

export type KioskCashEntry = { createdAt: Date; totalCents: number };

/**
 * Barverkäufe der Schützenstube als ein Beleg pro Kalendertag (Schweizer Zeit). Belegnummer
 * «KASSE-JJJJMMTT», Datum Mittag des Tages (eindeutig im richtigen Tag). Stornierte Einträge sind
 * gelöscht und fehlen deshalb.
 */
export function kioskCashDocuments(entries: KioskCashEntry[], currency: string): PaymentDoc[] {
  const days = new Map<string, { cents: number; count: number }>();
  for (const e of entries) {
    if (e.totalCents <= 0) continue;
    const d = zurichParts(e.createdAt).dateStr;
    const g = days.get(d) ?? { cents: 0, count: 0 };
    g.cents += e.totalCents;
    g.count += 1;
    days.set(d, g);
  }
  return [...days.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, g]) => ({
    type: "payment", source: "KIOSK", id: `kiosk-cash-${d}`, number: `KASSE-${d.replaceAll("-", "")}`, kind: "kiosk",
    label: `Schützenstube ${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)} (${g.count} ${g.count === 1 ? "Position" : "Positionen"})`,
    payment: { id: `kiosk-cash-${d}`, provider: "CASH", amountCents: g.cents, currency, paidAt: zurichToUtc(d, "12:00"), refundedAt: null },
  }));
}

export type JournalOptions = {
  from: string;
  to: string;
  /** Barverkäufe der Schützenstube buchen (Kasse / Ertrag Schützenstube). Standard: true */
  includeKioskCash?: boolean;
};

/** Alle Buchungen der Belege im Zeitraum [from, to] (inklusive), sortiert nach Datum und Beleg. */
export function buildJournal(docs: JournalDocument[], accounts: AccountPlan, opts: JournalOptions): JournalEntry[] {
  const out: JournalEntry[] = [];
  const push = (e: Omit<JournalEntry, "text"> & { text: string }) => {
    if (e.amountCents <= 0 || e.date < opts.from || e.date > opts.to) return;
    out.push({ ...e, text: cleanText(e.text) });
  };

  for (const d of docs) {
    const revenue = accounts[REVENUE_ACCOUNT[d.kind]];
    const bank = accounts.bankAccount;
    const debtors = accounts.receivableAccount;
    const base = { doc: cleanText(d.number, 64), source: d.source, kind: d.kind, docId: d.id };

    if (d.type === "payment") {
      if (d.source === "KIOSK" && opts.includeKioskCash === false) continue;
      const p = d.payment;
      // Bargeld (Reservation bar, Theke) auf die Kasse, Online-Zahlungen auf die Bank.
      const money = d.source === "ONLINE" ? bank : accounts.cashAccount;
      const via = d.source === "KIOSK" ? "Barverkäufe" : d.source === "CASH" ? "Barzahlung" : `Online-Zahlung ${providerLabel(p.provider)}`;
      push({ ...base, type: "payment", date: day(p.paidAt), text: `${via} ${d.label}`, debit: money, credit: revenue, amountCents: p.amountCents, currency: p.currency });
      for (const r of refundsOf(p)) {
        push({ ...base, type: "refund", date: day(r.at), text: `Rückerstattung ${via} ${d.label}`, debit: revenue, credit: money, amountCents: r.amountCents, currency: p.currency });
      }
      continue;
    }

    if (d.amountCents <= 0 || !d.issuedAt) continue;
    const label = `${d.number} ${d.label}`;
    const money = { amountCents: d.amountCents, currency: d.currency };
    // Rückerstattung: bei stornierter Rechnung ist der Ertrag schon zurückgebucht (Guthaben auf Debitoren).
    const refundDebit = d.status === "CANCELLED" ? debtors : revenue;

    push({ ...base, ...money, type: "issue", date: day(d.issuedAt), text: `Rechnung ${label}`, debit: debtors, credit: revenue });

    for (const p of d.onlinePayments) {
      const via = `Online-Zahlung ${providerLabel(p.provider)}`;
      const pm = { amountCents: p.amountCents, currency: p.currency };
      push({ ...base, ...pm, type: "payment", date: day(p.paidAt), text: `${via} ${label}`, debit: bank, credit: debtors });
      for (const r of refundsOf(p)) {
        push({ ...base, type: "refund", date: day(r.at), text: `Rückerstattung ${via} ${label}`, debit: p.surplus || r.toDebtors ? debtors : refundDebit, credit: bank, amountCents: r.amountCents, currency: p.currency });
      }
    }
    let rest = d.amountCents;
    for (const p of d.partPayments ?? []) {
      rest -= p.amountCents;
      if (p.method === "ONLINE") continue;
      push({ ...base, type: "payment", date: day(p.at), text: `Teilzahlung ${label}`, debit: p.method === "CASH" ? accounts.cashAccount : bank, credit: debtors, amountCents: p.amountCents, currency: d.currency });
    }
    if (d.status === "PAID" && !d.paidOnline) {
      push({ ...base, ...money, amountCents: rest, type: "payment", date: day(d.paidAt ?? d.issuedAt), text: `Zahlung ${label}`, debit: bank, credit: debtors });
      if (d.refundedAt) push({ ...base, ...money, type: "refund", date: day(d.refundedAt), text: `Rückerstattung ${label}`, debit: refundDebit, credit: bank });
    }

    if (d.status === "CANCELLED") {
      push({ ...base, ...money, type: "reversal", date: day(d.cancelledAt ?? d.issuedAt), text: `Storno ${label}`, debit: revenue, credit: debtors });
    }
  }

  return out.sort((a, b) =>
    a.date !== b.date ? (a.date < b.date ? -1 : 1)
      : a.doc !== b.doc ? a.doc.localeCompare(b.doc, "de-CH", { numeric: true })
        : TYPE_ORDER[a.type] - TYPE_ORDER[b.type],
  );
}

/* ------------------------------------------------------------------ Kontensaldi */

export type AccountSummary = {
  account: string;
  /** Bezeichnungen aus dem Kontenplan (mehrere, wenn sich Rollen ein Konto teilen) */
  names: string[];
  debitCents: number;
  creditCents: number;
  /** Soll minus Haben: positiv = Sollsaldo (Aktiven, Aufwand), negativ = Habensaldo (Ertrag) */
  balanceCents: number;
  currency: string;
};

/** Saldo pro Konto (und Währung) im Zeitraum, sortiert nach Kontonummer. */
export function summarizeAccounts(entries: JournalEntry[], accounts: AccountPlan, labels: Record<AccountKey, string>): AccountSummary[] {
  const names = new Map<string, string[]>();
  for (const [key, number] of Object.entries(accounts) as Array<[AccountKey, string]>) {
    names.set(number, [...(names.get(number) ?? []), labels[key]]);
  }
  const map = new Map<string, AccountSummary>();
  const get = (account: string, currency: string) => {
    const k = `${account}\u0000${currency}`;
    let s = map.get(k);
    if (!s) {
      s = { account, names: names.get(account) ?? [], debitCents: 0, creditCents: 0, balanceCents: 0, currency };
      map.set(k, s);
    }
    return s;
  };
  for (const e of entries) {
    const d = get(e.debit, e.currency);
    d.debitCents += e.amountCents;
    d.balanceCents += e.amountCents;
    const c = get(e.credit, e.currency);
    c.creditCents += e.amountCents;
    c.balanceCents -= e.amountCents;
  }
  return [...map.values()].sort((a, b) => a.account.localeCompare(b.account, "de-CH", { numeric: true }) || a.currency.localeCompare(b.currency));
}

/** Summe aller Buchungen pro Währung (Kontrollsumme). */
export function journalTotals(entries: JournalEntry[]) {
  const map = new Map<string, number>();
  for (const e of entries) map.set(e.currency, (map.get(e.currency) ?? 0) + e.amountCents);
  return [...map.entries()].map(([currency, cents]) => ({ currency, cents }));
}
