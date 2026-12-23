import "server-only";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n";
import type { AppContext } from "@/lib/tenant";
import { getFeeInvoice } from "@/modules/billing/queries";
import { buildFeeInvoiceDocument, type InvoiceDocumentData } from "@/modules/billing/render";
import { getBooking } from "@/modules/bookings/queries";
import { bookingInvoiceInclude, buildBookingInvoiceDocument } from "@/modules/bookings/invoice";
import { getOrder } from "@/modules/ammo/queries";
import { buildAmmoInvoiceDocument } from "@/modules/ammo/render";
import { parseAttachRef, shouldAttachInvoice } from "./attachment";

/**
 * Rechnungsdaten für Druckansicht, PDF-Download und Mail-Anhang aus einer Quelle.
 * Die …InvoiceFor-Funktionen prüfen, ob die angemeldete Person die Rechnung sehen darf (null = nein
 * oder nicht vorhanden); Anmeldung und Modul prüft der Aufrufer (requireModule, requireAmmo, requireTenant).
 */
type TenantCtx = AppContext & { tenant: NonNullable<AppContext["tenant"]> };

/** Beitragsrechnung. `reminder`: als Zahlungserinnerung, nur für die Verwaltung und offene Rechnungen. */
export async function feeInvoiceFor(ctx: TenantCtx, id: string, opts?: { reminder?: boolean }) {
  const inv = await getFeeInvoice(ctx, id);
  if (!inv) return null;
  const reminder = !!opts?.reminder && ctx.can("tenant.manage") && inv.status === "OPEN";
  const doc = await buildFeeInvoiceDocument({ ...inv, membership: await memberNumberOf(inv.membershipId) }, ctx.tenant.id, ctx.tenant.name, { reminder });
  return { inv, doc, reminder };
}

/**
 * Reservationsrechnung (id der Reservation). Das Mitglied eines Partnervereins darf seine Rechnung auch
 * dann öffnen, wenn der eigene Verein das Modul ausgeschaltet hat; im eigenen Verein gilt das Modul.
 * getBooking lässt nur das buchende Mitglied und die Verwaltung des Eigentümers zu.
 */
export async function bookingInvoiceFor(ctx: TenantCtx, id: string) {
  const booking = await getBooking(ctx, id);
  if (!booking || !booking.invoice || (!booking.isGuest && !ctx.hasModule("bookings"))) return null;
  return { booking, inv: booking.invoice, doc: await buildBookingInvoiceDocument(booking, booking.invoice) };
}

/** Munitionsrechnung (id der Bestellung). Sichtbar für Käufer und Verwaltung («ammo.manage»). */
export async function ammoInvoiceFor(ctx: TenantCtx, id: string) {
  const order = await getOrder(ctx.tenant.id, id);
  if (!order || !order.invoiceNumber) return null;
  if (order.userId !== ctx.user.id && !ctx.can("ammo.manage")) return null;
  return { order, doc: await ammoDocument(order, ctx.tenant.name) };
}

async function memberNumberOf(membershipId: string | null) {
  return membershipId ? db.membership.findUnique({ where: { id: membershipId }, select: { memberNumber: true } }) : null;
}

async function ammoDocument(order: Parameters<typeof buildAmmoInvoiceDocument>[0], tenantName: string): Promise<InvoiceDocumentData> {
  const doc = await buildAmmoInvoiceDocument(order, tenantName);
  // Gleiche Mitteilung wie im QR-Zahlteil der Druckansicht (src/modules/ammo/render.ts).
  return { ...doc, qrMessage: getT(doc.locale)("invoice.ammoTitle", { number: doc.number }).trim() };
}

async function attachEnabled(tenantId: string) {
  const p = await db.billingProfile.findUnique({ where: { tenantId }, select: { attachInvoicePdf: true } });
  return p?.attachInvoicePdf ?? true;
}

/**
 * Rechnung zu MailMessage.attachRef im Moment des Versands. null = kein Anhang (ausgeschaltet,
 * storniert oder die Mail gehört nicht zu diesem Verein). Wirft, wenn es die Rechnung nicht (mehr) gibt.
 */
export async function invoiceForMail(attachRef: string, mailTenantId: string | null): Promise<InvoiceDocumentData | null> {
  const ref = parseAttachRef(attachRef);
  if (!ref) throw new Error("Unbekannter Anhang");
  if (ref.kind === "fee") {
    const inv = await db.feeInvoice.findUnique({ where: { id: ref.id }, include: { run: true, tenant: { select: { name: true } } } });
    if (!inv) throw new Error("Rechnung nicht gefunden");
    if (!shouldAttachInvoice({ enabled: await attachEnabled(inv.tenantId), tenantIds: [inv.tenantId], mailTenantId, invoiceStatus: inv.status })) return null;
    // Mahnung nur, solange offen. Die neue Frist zählt ab dem Mahndatum, auch wenn die Mail später rausgeht.
    const reminder = !!ref.reminder && inv.status === "OPEN";
    return buildFeeInvoiceDocument({ ...inv, membership: await memberNumberOf(inv.membershipId) }, inv.tenantId, inv.tenant.name, { reminder, remindedAt: inv.remindedAt ?? undefined });
  }
  if (ref.kind === "booking") {
    const b = await db.booking.findUnique({ where: { id: ref.id }, include: bookingInvoiceInclude });
    if (!b?.invoice) throw new Error("Rechnung nicht gefunden");
    const attach = shouldAttachInvoice({
      enabled: await attachEnabled(b.tenantId), tenantIds: [b.tenantId, b.viaTenantId], mailTenantId,
      invoiceStatus: b.invoice.status, sourceCancelled: b.status === "CANCELLED" || b.status === "REJECTED",
    });
    return attach ? buildBookingInvoiceDocument(b, b.invoice) : null;
  }
  const order = await db.ammoOrder.findUnique({ where: { id: ref.id }, include: { items: { orderBy: { caliber: "asc" } }, tenant: { select: { name: true } } } });
  if (!order?.invoiceNumber) throw new Error("Rechnung nicht gefunden");
  const attach = shouldAttachInvoice({
    enabled: await attachEnabled(order.tenantId), tenantIds: [order.tenantId], mailTenantId,
    invoiceStatus: order.paymentStatus === "UNPAID" ? "OPEN" : order.paymentStatus, sourceCancelled: order.status === "CANCELLED",
  });
  return attach ? ammoDocument(order, order.tenant.name) : null;
}
