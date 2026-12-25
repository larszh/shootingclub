import "server-only";
import { db } from "@/lib/db";
import { feeInvoiceTitle } from "@/modules/billing/fee-title";
import { paymentReviewBadge } from "./logic";
import { bookerName } from "@/modules/bookings/guest";

export type TenantPaymentKind = "BOOKING" | "FEE" | "EVENT";

export type TenantPaymentRow = {
  id: string;
  kind: TenantPaymentKind;
  provider: string;
  providerRef: string;
  status: string;
  amountCents: number;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
  title: string;
  memberName: string | null;
  href: string;
  /** Schon zurückerstattet (ganz oder teilweise) */
  refundedCents: number;
  /** Prüfhinweis (Rückerstattung prüfen / Betrag weicht ab), sonst null. */
  review: { label: string; tone: "warn" | "accent" } | null;
};

/** Alle Online-Zahlungen des Vereins (Reservationen, Beitragsrechnungen und Anlässe), neueste zuerst. */
export async function listTenantPayments(tenantId: string, opts?: { kind?: TenantPaymentKind; status?: string; take?: number }): Promise<TenantPaymentRow[]> {
  const kindWhere = opts?.kind === "BOOKING" ? { bookingId: { not: null } } : opts?.kind === "FEE" ? { feeInvoiceId: { not: null } } : opts?.kind === "EVENT" ? { eventGuestId: { not: null } } : {};
  const rows = await db.payment.findMany({
    where: {
      AND: [
        { OR: [{ tenantId }, { booking: { tenantId } }, { feeInvoice: { tenantId } }] },
        kindWhere,
        opts?.status ? { status: opts.status } : {},
      ],
    },
    include: {
      booking: { select: { id: true, startsAt: true, user: { select: { name: true } }, guestName: true, resource: { select: { name: true } } } },
      eventGuest: { select: { name: true, event: { select: { title: true } } } },
      feeInvoice: { select: { id: true, number: true, memberName: true, categoryName: true, year: true, runId: true, membershipId: true, run: { select: { title: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(opts?.take ?? 200, 1), 1000),
  });
  return rows.map((p) => {
    const fee = p.feeInvoice;
    const b = p.booking;
    return {
      id: p.id,
      kind: fee ? "FEE" : p.eventGuest ? "EVENT" : "BOOKING",
      provider: p.provider,
      providerRef: p.providerRef,
      status: p.status,
      amountCents: p.amountCents,
      currency: p.currency,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      title: fee ? `${feeInvoiceTitle(fee, `Mitgliederbeitrag ${fee.year}`)} · ${fee.number}` : b ? `Reservation ${b.resource.name}` : p.eventGuest ? p.eventGuest.event.title : "Zahlung",
      memberName: fee ? fee.memberName : b ? bookerName(b) : p.eventGuest?.name ?? null,
      href: `/admin/bookings/payments/${p.id}`,
      refundedCents: p.refundedCents,
      review: paymentReviewBadge(p),
    };
  });
}
