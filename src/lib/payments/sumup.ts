import { asLookupError, asRefundError, PaymentError, REFUND_TIMEOUT_MS, RefundRejectedError, type CheckoutInput, type PaymentProvider, type RefundInput, type StatusResult } from "./types";

export type SumUpCredentials = { apiKey: string; merchantCode: string };

/** SumUp Online Checkout (Hosted Checkout). */
export class SumUpProvider implements PaymentProvider {
  readonly key = "SUMUP" as const;
  constructor(private readonly creds: SumUpCredentials) {
    if (!creds.apiKey || !creds.merchantCode) throw new PaymentError("SumUp: API Key oder Händlercode fehlt");
  }

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`https://api.sumup.com${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${this.creds.apiKey}`, "Content-Type": "application/json", Accept: "application/json", ...(init?.headers ?? {}) },
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new PaymentError(`SumUp: ${String(json.message ?? json.error_message ?? json.detail ?? res.status)}`, json, res.status);
    return json as T;
  }

  async createCheckout(input: CheckoutInput) {
    const r = await this.call<{ id: string; hosted_checkout_url?: string }>("/v0.1/checkouts", {
      method: "POST",
      body: JSON.stringify({
        checkout_reference: `${input.reference}-${Date.now()}`,
        amount: Math.round(input.amountCents) / 100,
        currency: input.currency.toUpperCase(),
        merchant_code: this.creds.merchantCode,
        description: input.description.slice(0, 255),
        return_url: input.successUrl,
        redirect_url: input.successUrl,
        hosted_checkout: { enabled: true },
      }),
    });
    if (!r.hosted_checkout_url) throw new PaymentError("SumUp: keine Hosted-Checkout-URL erhalten", r);
    return { redirectUrl: r.hosted_checkout_url, providerRef: r.id };
  }

  async fetchStatus(checkoutId: string): Promise<StatusResult> {
    const r = await this.call<{ status: string; amount?: number; currency?: string }>(`/v0.1/checkouts/${encodeURIComponent(checkoutId)}`);
    const amount = { amountCents: typeof r.amount === "number" ? Math.round(r.amount * 100) : null, currency: r.currency ?? null };
    if (r.status === "PAID") return { status: "PAID", ...amount, details: r };
    if (r.status === "FAILED" || r.status === "EXPIRED") return { status: "FAILED", ...amount, details: r };
    return { status: "PENDING", ...amount, details: r };
  }

  async refund(input: RefundInput) {
    let txId: string | null;
    try {
      txId = sumUpTransactionId(input.details) ?? sumUpTransactionId(await this.call(`/v0.1/checkouts/${encodeURIComponent(input.providerRef)}`, { signal: AbortSignal.timeout(REFUND_TIMEOUT_MS) }));
    } catch (e) {
      throw asLookupError(e);
    }
    if (!txId) throw new RefundRejectedError("SumUp: Transaktion nicht gefunden");
    try {
      await this.call(`/v1.0/merchants/${encodeURIComponent(this.creds.merchantCode)}/payments/${encodeURIComponent(txId)}/refunds`, {
        method: "POST",
        // Betrag in Rappen (anders als beim Checkout)
        body: JSON.stringify({ amount: input.amountCents }),
        signal: AbortSignal.timeout(REFUND_TIMEOUT_MS),
      });
      return { ref: txId };
    } catch (e) {
      throw asRefundError(e);
    }
  }
}

/** Erfolgreiche Transaktion eines Checkouts. */
export function sumUpTransactionId(checkout: unknown): string | null {
  const c = checkout as { transaction_id?: unknown; transactions?: Array<{ id?: unknown; status?: unknown }> } | null;
  const tx = Array.isArray(c?.transactions) ? c.transactions.find((t) => t.status === "SUCCESSFUL") : undefined;
  const id = tx?.id ?? c?.transaction_id;
  return typeof id === "string" && id ? id : null;
}
