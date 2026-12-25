import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { feeOpenCents } from "./types";
import type { PartMethod } from "./part-types";

/**
 * Teilzahlungen an Beitragsrechnungen. `FeeInvoice.paidCents` ist immer die Summe der Zeilen; jede
 * Änderung läuft unter Zeilensperre auf der Rechnung. Deckt die Summe den Betrag, ist sie bezahlt.
 * Eine auf einmal bezahlte Rechnung hat keine Zeilen: dort genügen Status und Bezahlt-Datum.
 */

type Tx = Prisma.TransactionClient;

export type LockedFeeInvoice = { id: string; tenantId: string; status: string; amountCents: number; paidCents: number; currency: string; paymentNote: string | null; number: string };

/** Rechnung sperren und auf dem festgeschriebenen Stand lesen (ein gewöhnliches Lesen sähe unter REPEATABLE READ den alten). */
export async function lockFeeInvoice(tx: Tx, id: string): Promise<LockedFeeInvoice | null> {
  const [inv] = await tx.$queryRaw<LockedFeeInvoice[]>`SELECT id, tenantId, status, amountCents, paidCents, currency, paymentNote, number FROM \`FeeInvoice\` WHERE id = ${id} FOR UPDATE`;
  return inv ?? null;
}

export type PartInput = { amountCents: number; paidAt: Date; method: PartMethod; note?: string | null; importKey?: string | null; paymentId?: string | null; actor?: { id: string; name: string } | null };

/** Teilzahlung an die gesperrte, offene Rechnung buchen. Höchstens bis zum offenen Betrag. */
export async function addPartPayment(tx: Tx, inv: LockedFeeInvoice, p: PartInput): Promise<{ closed: boolean }> {
  const open = feeOpenCents(inv);
  if (p.amountCents <= 0 || p.amountCents > open) throw new Error("Teilzahlung ausserhalb des offenen Betrags");
  await tx.feePayment.create({
    data: {
      tenantId: inv.tenantId, feeInvoiceId: inv.id, amountCents: p.amountCents, paidAt: p.paidAt, method: p.method, note: p.note?.slice(0, 191) || null,
      importKey: p.importKey ?? null, paymentId: p.paymentId ?? null, createdById: p.actor?.id ?? null, createdByName: p.actor?.name.slice(0, 191) ?? null,
    },
  });
  return { closed: await syncPaidCents(tx, inv) };
}

/** Summe nachführen; ist alles bezahlt, wird die Rechnung geschlossen (Datum der letzten Teilzahlung). */
async function syncPaidCents(tx: Tx, inv: LockedFeeInvoice): Promise<boolean> {
  const sum = await tx.feePayment.aggregate({ where: { feeInvoiceId: inv.id }, _sum: { amountCents: true }, _max: { paidAt: true } });
  const paidCents = sum._sum.amountCents ?? 0;
  const covered = paidCents >= inv.amountCents;
  const wasCovered = inv.status === "PAID" && inv.paidCents >= inv.amountCents;
  await tx.feeInvoice.update({
    where: { id: inv.id },
    data: { paidCents, ...(covered ? { status: "PAID", paidAt: sum._max.paidAt } : wasCovered ? { status: "OPEN", paidAt: null } : {}) },
  });
  return covered;
}

export type PartResult = { ok: true; closed: boolean } | { ok: false; code: "notFound" | "notOpen" | "amount" | "reopenFirst" | "online"; openCents?: number };

export async function recordPartPayment(tenantId: string, invoiceId: string, p: PartInput): Promise<PartResult> {
  return db.$transaction(async (tx) => {
    const inv = await lockFeeInvoice(tx, invoiceId);
    if (!inv || inv.tenantId !== tenantId) return { ok: false, code: "notFound" };
    if (inv.status !== "OPEN") return { ok: false, code: "notOpen" };
    if (!Number.isInteger(p.amountCents) || p.amountCents <= 0 || p.amountCents > feeOpenCents(inv)) return { ok: false, code: "amount", openCents: feeOpenCents(inv) };
    return { ok: true, ...(await addPartPayment(tx, inv, p)) };
  });
}

/** Teilzahlung entfernen (falsch erfasst oder zurückbezahlt). War die Rechnung nur damit gedeckt, ist sie wieder offen. */
export async function removePartPayment(tenantId: string, partId: string): Promise<PartResult & { invoiceId?: string; amountCents?: number }> {
  const head = await db.feePayment.findFirst({ where: { id: partId, tenantId }, select: { feeInvoiceId: true } });
  if (!head) return { ok: false, code: "notFound" };
  return db.$transaction(async (tx) => {
    const inv = await lockFeeInvoice(tx, head.feeInvoiceId);
    const part = await tx.feePayment.findUnique({ where: { id: partId } });
    if (!inv || !part) return { ok: false, code: "notFound" };
    // Online bezahltes Geld geht über die Rückerstattung zurück, nicht durch Löschen
    if (part.method === "ONLINE") return { ok: false, code: "online" };
    if (inv.status !== "OPEN" && !(inv.status === "PAID" && inv.paidCents >= inv.amountCents)) return { ok: false, code: "reopenFirst" };
    await tx.feePayment.delete({ where: { id: partId } });
    await syncPaidCents(tx, inv);
    return { ok: true, closed: false, invoiceId: inv.id, amountCents: part.amountCents };
  });
}

/**
 * Online-Teilzahlung zurückerstattet, während die Rechnung noch offen ist: Der Betrag ist wieder geschuldet.
 * Gibt an, ob die Rechnung angepasst wurde. Ist sie bezahlt, bleibt sie es (der Verein gibt Ertrag zurück).
 */
export async function reducePartPayment(tx: Tx, paymentId: string, amountCents: number): Promise<boolean> {
  const part = await tx.feePayment.findUnique({ where: { paymentId } });
  if (!part) return false;
  const inv = await lockFeeInvoice(tx, part.feeInvoiceId);
  if (!inv || inv.status !== "OPEN") return false;
  // Zeile bleibt auch bei 0 stehen: Sie kennzeichnet die Zahlung als Teilzahlung (Buchhaltung).
  await tx.feePayment.update({ where: { id: part.id }, data: { amountCents: Math.max(0, part.amountCents - amountCents) } });
  await syncPaidCents(tx, inv);
  return true;
}

/** Kennung einer Bankgutschrift: dieselbe Datei nochmals eingelesen ergibt dieselbe Kennung. */
export function creditKey(c: { bookingDate: string; amountCents: number; currency: string; reference: string | null; debtorName: string | null; bankRef?: string | null }) {
  return createHash("sha256").update(JSON.stringify([c.bookingDate, c.amountCents, c.currency, c.reference ?? "", c.debtorName ?? "", c.bankRef ?? ""])).digest("hex");
}
