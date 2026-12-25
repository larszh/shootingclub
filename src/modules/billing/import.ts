import "server-only";
import { db } from "@/lib/db";
import { compactCode } from "@/lib/qr-reference";
import type { CamtCredit } from "./camt";
import { creditKey } from "./part-payments";
import { feeOpenCents } from "./types";
import type { ImportPreviewItem, ImportTarget } from "./import-types";
import { bookerName } from "@/modules/bookings/guest";

export type { ImportPreviewItem, ImportTarget, ImportStatus } from "./import-types";

type Candidate = Omit<ImportTarget, "openCents"> & { openCents: number } & { reference: string | null };

async function loadCandidates(tenantId: string, since: Date): Promise<Candidate[]> {
  const [fees, invoices, ammo] = await Promise.all([
    db.feeInvoice.findMany({
      where: { tenantId, issuedAt: { gte: since } },
      select: { id: true, number: true, reference: true, amountCents: true, paidCents: true, currency: true, status: true, memberName: true, year: true, categoryName: true },
    }),
    db.invoice.findMany({
      where: { tenantId, issuedAt: { gte: since } },
      select: { id: true, number: true, reference: true, amountCents: true, currency: true, status: true, booking: { select: { user: { select: { name: true } }, guestName: true, resource: { select: { name: true } } } } },
    }),
    // Munitionsrechnungen entstehen bei der Ausgabe (invoiceNumber + invoiceIssuedAt gesetzt).
    db.ammoOrder.findMany({
      where: { tenantId, invoiceNumber: { not: null }, invoiceIssuedAt: { gte: since } },
      select: { id: true, invoiceNumber: true, reference: true, totalCents: true, currency: true, status: true, paymentStatus: true, user: { select: { name: true } }, items: { select: { productName: true }, take: 2 } },
    }),
  ]);
  return [
    ...fees.map((f) => ({ kind: "FEE" as const, id: f.id, number: f.number, reference: f.reference, amountCents: f.amountCents, openCents: feeOpenCents(f), currency: f.currency, status: f.status, name: f.memberName, label: `Beitrag ${f.year} · ${f.categoryName}` })),
    ...invoices.map((i) => ({ kind: "BOOKING" as const, id: i.id, number: i.number, reference: i.reference, amountCents: i.amountCents, openCents: i.amountCents, currency: i.currency, status: i.status, name: bookerName(i.booking), label: `Reservation ${i.booking.resource.name}` })),
    ...ammo.map((a) => ({
      kind: "AMMO" as const,
      id: a.id,
      number: a.invoiceNumber ?? "",
      reference: a.reference,
      amountCents: a.totalCents,
      openCents: a.totalCents,
      currency: a.currency,
      // gleiche Statuswerte wie bei den anderen Rechnungen: OPEN | PAID | CANCELLED
      status: a.paymentStatus === "PAID" ? "PAID" : a.paymentStatus === "CANCELLED" || a.status !== "ISSUED" ? "CANCELLED" : "OPEN",
      name: a.user?.name ?? "Ehemaliges Mitglied",
      label: `Munition${a.items.length ? ` · ${a.items.map((i) => i.productName).join(", ")}` : ""}`.slice(0, 120),
    })),
  ];
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Rechnungsnummern, die als eigenes «Wort» in der Mitteilung vorkommen (auch ohne Bindestriche). */
function numberMentioned(text: string, number: string) {
  if (!text || !number) return false;
  const upper = text.toUpperCase();
  const n = number.toUpperCase();
  const variants = new Set([n, n.replace(/[-\s]/g, ""), n.replace(/-/g, " ")]);
  for (const v of variants) {
    if (v.length < 4) continue;
    if (new RegExp(`(?<![A-Z0-9])${escapeRe(v)}(?![0-9])`).test(upper)) return true;
  }
  return false;
}

function toTarget(c: Candidate): ImportTarget {
  return { kind: c.kind, id: c.id, number: c.number, name: c.name, label: c.label, amountCents: c.amountCents, openCents: c.openCents, currency: c.currency, status: c.status };
}

/**
 * Ordnet Gutschriften offenen Rechnungen zu:
 * 1. über die QR-Referenz (eindeutig),
 * 2. sonst über Rechnungsnummer in der Mitteilung und exakten Betrag.
 * Berücksichtigt Mitgliederbeiträge, Reservations- und Munitionsrechnungen.
 */
/** So weit dürfen das von Hand erfasste Datum und das Buchungsdatum der Bank auseinanderliegen. */
const MANUAL_WINDOW_MS = 10 * 86_400_000;

export async function matchCredits(tenantId: string, credits: CamtCredit[], since: Date): Promise<ImportPreviewItem[]> {
  const candidates = await loadCandidates(tenantId, since);
  const byRef = new Map<string, Candidate[]>();
  for (const c of candidates) {
    if (!c.reference) continue;
    const k = compactCode(c.reference);
    byRef.set(k, [...(byRef.get(k) ?? []), c]);
  }
  // Offener Rest pro Rechnung im Verlauf der Datei: Eine Rechnung kann in Raten bezahlt sein.
  const remaining = new Map<string, number>();
  const booked = new Set(
    (await db.feePayment.findMany({ where: { tenantId, importKey: { in: [...new Set(credits.map(creditKey))] } }, select: { importKey: true } })).map((p) => p.importKey!),
  );
  const seenKeys = new Set<string>();
  // Von Hand erfasste Raten: dieselbe Zahlung kommt später oft nochmals in der Bankdatei
  const manual = await db.feePayment.findMany({
    where: { tenantId, method: { in: ["BANK", "OTHER"] }, importKey: null, amountCents: { in: [...new Set(credits.map((c) => c.amountCents))] }, feeInvoice: { status: "OPEN" } },
    select: { feeInvoiceId: true, amountCents: true, paidAt: true },
  });

  return credits.map((cr) => {
    const text = [cr.message, cr.reference ?? ""].join(" ");
    let matchedBy: ImportPreviewItem["matchedBy"] = null;
    let found: Candidate[] = [];
    if (cr.reference && byRef.has(compactCode(cr.reference))) {
      found = byRef.get(compactCode(cr.reference))!;
      matchedBy = "reference";
    } else {
      const mentioned = candidates.filter((c) => numberMentioned(text, c.number));
      if (mentioned.length) {
        matchedBy = "number";
        const sameAmount = mentioned.filter((c) => (c.amountCents === cr.amountCents || c.openCents === cr.amountCents) && c.currency === cr.currency);
        const openSameAmount = sameAmount.filter((c) => c.status === "OPEN");
        found = openSameAmount.length === 1 ? openSameAmount : sameAmount.length ? sameAmount : mentioned;
      }
    }

    const base = { ...cr, matchedBy, candidates: found.slice(0, 5).map((c) => ({ number: c.number, name: c.name })) };
    if (found.length === 0) return { ...base, status: "unmatched" as const, reason: cr.reference ? "Referenz unbekannt" : null, target: null };
    if (found.length > 1) return { ...base, status: "ambiguous" as const, reason: `${found.length} mögliche Rechnungen`, target: null };

    const c = found[0]!;
    const target = toTarget(c);
    const claimKey = `${c.kind}:${c.id}`;
    if (c.status === "PAID") return { ...base, status: "already_paid" as const, reason: null, target };
    if (c.status === "CANCELLED") return { ...base, status: "unmatched" as const, reason: `Rechnung ${c.number} ist storniert`, target };
    const key = creditKey(cr);
    if (c.kind === "FEE" && booked.has(key)) return { ...base, status: "already_paid" as const, reason: null, target };
    const open = remaining.get(claimKey) ?? c.openCents;
    if (open <= 0 || (c.kind === "FEE" && seenKeys.has(key))) return { ...base, status: "duplicate" as const, reason: `${c.number} kommt mehrfach vor`, target };
    target.openCents = open;
    if (c.currency !== cr.currency) return { ...base, status: "amount_mismatch" as const, reason: `Währung ${cr.currency} statt ${c.currency}`, target };
    seenKeys.add(key);
    if (c.kind === "FEE") {
      const day = Date.parse(cr.bookingDate);
      const i = manual.findIndex((m) => m.feeInvoiceId === c.id && m.amountCents === cr.amountCents && Math.abs(m.paidAt.getTime() - day) <= MANUAL_WINDOW_MS);
      if (i >= 0) {
        manual.splice(i, 1);
        target.maybeBooked = true;
        // Nicht vom Rest abziehen: Die Gutschrift ist vermutlich schon enthalten
        return { ...base, status: cr.amountCents < open ? ("partial" as const) : cr.amountCents === open ? ("matched" as const) : ("amount_mismatch" as const), reason: null, target };
      }
    }
    // Nur Beiträge kennen Teilzahlungen; sonst deckt jede Gutschrift die Rechnung (mit Rückfrage)
    remaining.set(claimKey, c.kind === "FEE" ? open - cr.amountCents : 0);
    if (c.kind === "FEE" && cr.amountCents < open) return { ...base, status: "partial" as const, reason: null, target };
    if (cr.amountCents !== open) return { ...base, status: "amount_mismatch" as const, reason: null, target };
    return { ...base, status: "matched" as const, reason: null, target };
  });
}
