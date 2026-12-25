import type { PaymentProviderKey } from "./catalog";

export type CheckoutInput = {
  tenantId: string;
  amountCents: number;
  currency: string;
  /** Eigene Referenz (Buchungs-ID, Rechnungsnummer) – erscheint beim Anbieter als Bestellnummer */
  reference: string;
  description: string;
  successUrl: string;
  cancelUrl: string;
  /** Rücksprung bei abgelehnter Zahlung (Standard: successUrl, dort wird der Status geprüft) */
  failedUrl?: string;
  customerEmail?: string;
  /** Zusätzliche Metadaten (nur Stripe) */
  metadata?: Record<string, string>;
};

export type CheckoutResult = { redirectUrl: string; providerRef: string };

/**
 * Status beim Anbieter. amountCents/currency: vom Anbieter gemeldeter Betrag (null = unbekannt).
 * Eine Zahlung wird nur als bezahlt verbucht, wenn Betrag und Währung übereinstimmen.
 */
export type StatusResult = {
  status: "PAID" | "PENDING" | "FAILED";
  amountCents?: number | null;
  currency?: string | null;
  details?: unknown;
};

export type RefundInput = {
  providerRef: string;
  /** Anbieterdaten der Zahlung (detailsJson, ohne Prüfhinweis) */
  details: unknown;
  amountCents: number;
  currency: string;
  /** Eindeutig pro Rückerstattung */
  idempotencyKey: string;
};

/** Zeitlimite für eine Rückerstattung beim Anbieter. */
export const REFUND_TIMEOUT_MS = 25_000;

export interface PaymentProvider {
  readonly key: PaymentProviderKey;
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
  /** Status direkt beim Anbieter abfragen (nie dem Webhook-Inhalt allein vertrauen). */
  fetchStatus(providerRef: string): Promise<StatusResult>;
  /**
   * Geld zurückgeben. Wirft RefundRejectedError, wenn der Anbieter klar abgelehnt hat. Jeder andere
   * Fehler heisst: unklar, ob das Geld zurückgeht.
   */
  refund(input: RefundInput): Promise<{ ref: string | null }>;
  /** Zugangsdaten prüfen (optional). */
  testConnection?(): Promise<void>;
}

export class PaymentError extends Error {
  /** `httpStatus`: Antwort des Anbieters, fehlt bei Fehlern vor oder ohne Antwort */
  constructor(message: string, public readonly details?: unknown, public readonly httpStatus?: number) {
    super(message);
    this.name = "PaymentError";
  }
}

/** Der Anbieter hat die Rückerstattung abgelehnt (oder sie wurde nie abgeschickt): kein Geld bewegt. */
export class RefundRejectedError extends PaymentError {
  /** `unreachable`: gar nicht erst beauftragt, weil der Anbieter beim Nachschauen nicht antwortete */
  constructor(message: string, details?: unknown, public readonly unreachable = false) {
    super(message, details);
    this.name = "RefundRejectedError";
  }
}

/** Fehler beim Nachschauen vor dem Auftrag: noch nichts beauftragt, also sicher kein Geld bewegt. */
export function asLookupError(e: unknown): RefundRejectedError {
  if (e instanceof PaymentError && e.httpStatus && e.httpStatus < 500) return new RefundRejectedError(e.message, e.details);
  return new RefundRejectedError(e instanceof Error ? e.message : String(e), undefined, true);
}

/** Klare Antwort 4xx = abgelehnt. 5xx, Zeitüberschreitung und Netzfehler bleiben unklar. */
export function asRefundError(e: unknown): unknown {
  if (e instanceof PaymentError && e.httpStatus && e.httpStatus < 500 && e.httpStatus !== 408) return new RefundRejectedError(e.message, e.details);
  return e;
}
