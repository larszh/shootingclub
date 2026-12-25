import "server-only";
import { db } from "@/lib/db";
import { ensureReference } from "@/modules/billing/reference";
import { dueDateInDays } from "@/modules/billing/dates";
import { getBillingProfile, profileToCreditor } from "@/modules/billing/profile";
import type { InvoiceDocumentData } from "@/modules/billing/render";
import { renderQrBillSvg } from "@/lib/qr-bill";
import { formatDate, getT, getTenantLocale } from "@/lib/i18n";
import { formatTimeRange, zurichParts } from "@/lib/time";
import { discountReasonLabel } from "./i18n";
import { formatDuration } from "./types";
import { personsSuffix } from "./pricing";
import { displayEmail } from "@/modules/members/types";

/**
 * Legt für eine bestätigte Rechnungs-Buchung eine Rechnung mit fortlaufender Nummer an (idempotent).
 * Bei QR-IBAN im Rechnungsprofil erhält die Rechnung sofort eine QR-Referenz.
 */
export async function ensureInvoiceForBooking(bookingId: string) {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { invoice: true } });
  if (!b || b.invoice || b.paymentMethod !== "INVOICE" || b.totalCents <= 0) return b?.invoice ?? null;
  const settings = await db.bookingSettings.findUnique({ where: { tenantId: b.tenantId } });
  const prefix = settings?.invoicePrefix ?? "R-";
  const dueDays = settings?.invoiceDueDays ?? 30;
  const now = new Date();
  const year = zurichParts(now).dateStr.slice(0, 4);
  for (let attempt = 0; attempt < 5; attempt++) {
    const count = await db.invoice.count({ where: { tenantId: b.tenantId, number: { startsWith: `${prefix}${year}-` } } });
    const number = `${prefix}${year}-${String(count + 1 + attempt).padStart(4, "0")}`;
    let created;
    try {
      created = await db.invoice.create({
        data: { tenantId: b.tenantId, bookingId: b.id, number, dueAt: dueDateInDays(dueDays), amountCents: b.totalCents, currency: b.currency },
      });
    } catch (e) {
      // Parallel angelegt (bookingId ist eindeutig)? Dann die bestehende Rechnung verwenden.
      const existing = await db.invoice.findUnique({ where: { bookingId: b.id } });
      if (existing) return existing;
      if (attempt === 4) throw e;
      continue;
    }
    const reference = await ensureReference("BOOKING", created);
    return reference ? { ...created, reference } : created;
  }
  return null;
}

/** Für buildBookingInvoiceDocument nötige Verknüpfungen (Teilmenge von getBooking). */
export const bookingInvoiceInclude = {
  resource: { select: { name: true } },
  tenant: { select: { id: true, name: true } },
  user: { select: { name: true, email: true, street: true, zip: true, city: true } },
  invoice: true,
} as const;

type BookingForInvoice = {
  startsAt: Date; endsAt: Date; durationMinutes: number; persons: number; isFlatRate: boolean;
  discountCents: number; discountReason: string | null; priceRuleLabel: string | null;
  resource: { name: string };
  tenant: { id: string; name: string };
  user: { name: string; email: string; street: string | null; zip: string | null; city: string | null } | null;
};
type BookingInvoice = { id: string; tenantId: string; number: string; reference: string | null; issuedAt: Date; dueAt: Date; status: string; amountCents: number; currency: string };

/**
 * Druckdaten einer Reservationsrechnung (Druckansicht und PDF). Rechnungssteller ist immer der Verein,
 * dem die Anlage gehört. Ältere offene Rechnungen erhalten bei QR-IBAN jetzt ihre Referenz (wird gespeichert).
 */
export async function buildBookingInvoiceDocument(b: BookingForInvoice, inv: BookingInvoice): Promise<InvoiceDocumentData> {
  const issuer = b.tenant;
  const [settings, profile, locale] = await Promise.all([
    db.bookingSettings.findUnique({ where: { tenantId: issuer.id }, select: { invoiceNote: true } }),
    getBillingProfile(issuer.id, issuer.name),
    getTenantLocale(issuer.id),
  ]);
  const t = getT(locale);
  const creditor = profileToCreditor(profile, issuer.name);
  const reference = inv.status === "OPEN" && profile.qrIban ? await ensureReference("BOOKING", inv, profile.iban) : null;
  const qrMessage = `${t("invoice.title")} ${inv.number}`;
  const debtor = b.user ? { name: b.user.name, street: b.user.street, zip: b.user.zip, city: b.user.city } : null;
  const qrSvg = inv.status === "OPEN"
    ? await renderQrBillSvg({ amountCents: inv.amountCents, currency: inv.currency, creditor, debtor, message: qrMessage, reference, locale })
    : null;
  return {
    locale,
    title: t("invoice.title"),
    number: inv.number,
    issuedAt: inv.issuedAt,
    dueAt: inv.dueAt,
    status: inv.status,
    currency: inv.currency,
    payee: creditor,
    debtor: { name: b.user?.name ?? t("invoice.guest"), email: displayEmail(b.user?.email), street: b.user?.street, zip: b.user?.zip, city: b.user?.city },
    lines: [{
      label: [t("invoice.bookingLine", { resource: b.resource.name }), personsSuffix(b, t)].filter(Boolean).join(" · "),
      sublabel: [`${formatDate(b.startsAt, locale, { weekday: "long" })}, ${formatTimeRange(b.startsAt, b.endsAt)}`, formatDuration(b.durationMinutes, t), b.priceRuleLabel].filter(Boolean).join(" · "),
      // Preis vor Rabatt (inkl. Preisregel): Position minus Rabatt ergibt immer den Rechnungsbetrag.
      amountCents: inv.amountCents + b.discountCents,
    }],
    discount: b.discountCents > 0 ? { label: discountReasonLabel(b.discountReason, t) ?? t("invoice.discount"), amountCents: b.discountCents } : null,
    totalCents: inv.amountCents,
    note: settings?.invoiceNote ?? null,
    reference,
    qrSvg,
    qrMessage,
  };
}
