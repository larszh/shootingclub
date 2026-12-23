/**
 * Rechnungsarten für Download und Mail-Anhang, Dateinamen und die Entscheidung, ob ein Anhang
 * mitgeschickt wird. Rein funktional (ohne Datenbank), auch in Client-Komponenten nutzbar.
 */

export const INVOICE_KINDS = ["fee", "booking", "ammo"] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];

export function isInvoiceKind(v: unknown): v is InvoiceKind {
  return typeof v === "string" && (INVOICE_KINDS as readonly string[]).includes(v);
}

const ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;

export function isInvoiceId(v: unknown): v is string {
  return typeof v === "string" && ID_PATTERN.test(v);
}

/**
 * Pfad zum PDF. `id` wie bei der Druckansicht: Beitragsrechnung (FeeInvoice), Reservation (Booking)
 * bzw. Munitionsbestellung (AmmoOrder).
 */
export function invoicePdfPath(kind: InvoiceKind, id: string, opts?: { reminder?: boolean }): string {
  return `/api/invoices/${kind}/${encodeURIComponent(id)}/pdf${opts?.reminder ? "?reminder=1" : ""}`;
}

/** Rechnung zu einem Link auf die Druckansicht (z.B. «/bookings/<id>/invoice»), null bei anderen Links. */
export function invoiceFromPrintHref(href: string): { kind: InvoiceKind; id: string } | null {
  const m = /^\/(?:billing\/invoices\/([^/]+)\/print|bookings\/([^/]+)\/invoice|ammo\/([^/]+)\/invoice)$/.exec(href);
  if (!m) return null;
  const id = m[1] ?? m[2] ?? m[3];
  return isInvoiceId(id) ? { kind: m[1] ? "fee" : m[2] ? "booking" : "ammo", id } : null;
}

/** Wert für MailMessage.attachRef, z.B. «booking-invoice:<bookingId>» (gleiche ids wie invoicePdfPath). */
export function invoiceAttachRef(kind: InvoiceKind, id: string): string {
  return `${kind}-invoice:${id}`;
}

/** Beitragsrechnung als Zahlungserinnerung anhängen. */
export function feeReminderAttachRef(id: string): string {
  return `fee-reminder:${id}`;
}

export function parseAttachRef(ref: string | null | undefined): { kind: InvoiceKind; id: string; reminder?: true } | null {
  const r = /^fee-reminder:(.+)$/.exec(ref ?? "");
  if (r) return isInvoiceId(r[1]) ? { kind: "fee", id: r[1], reminder: true } : null;
  const m = /^([a-z]+)-invoice:(.+)$/.exec(ref ?? "");
  return m && isInvoiceKind(m[1]) && isInvoiceId(m[2]) ? { kind: m[1], id: m[2] } : null;
}

/** «Rechnung MB-2026-0042» → «Rechnung-MB-2026-0042.pdf» (nur ASCII, ohne Pfad- und Steuerzeichen). */
export function invoicePdfFilename(title: string, number: string): string {
  const clean = (s: string) =>
    s.replace(/[äöü]/gi, (c) => ({ ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue" })[c] ?? c)
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  return `${[clean(title), clean(number)].filter(Boolean).join("-").slice(0, 100) || "Rechnung"}.pdf`;
}

/** Zustand der Rechnung im Moment des Versands. */
export type AttachmentState = {
  /** Rechnungsprofil des Rechnungsstellers: «Rechnung als PDF anhängen». Ohne Profil gilt der Standard (ein). */
  enabled: boolean;
  /** Vereine, über die eine Mail zu dieser Rechnung laufen darf (Rechnungssteller, bei Partnerbuchungen auch der Partnerverein). */
  tenantIds: Array<string | null | undefined>;
  mailTenantId: string | null | undefined;
  /** OPEN | PAID | CANCELLED */
  invoiceStatus: string;
  /** Reservation bzw. Bestellung storniert oder abgelehnt. */
  sourceCancelled?: boolean;
};

/** true = Rechnung anhängen. Storniert (Rechnung oder Reservation), ausgeschaltet oder fremder Verein: kein Anhang. */
export function shouldAttachInvoice(s: AttachmentState): boolean {
  if (!s.enabled) return false;
  if (!s.mailTenantId || !s.tenantIds.includes(s.mailTenantId)) return false;
  if (s.sourceCancelled) return false;
  return s.invoiceStatus === "OPEN" || s.invoiceStatus === "PAID";
}
