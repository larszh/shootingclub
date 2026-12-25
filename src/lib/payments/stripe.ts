import Stripe from "stripe";
import { asLookupError, PaymentError, REFUND_TIMEOUT_MS, RefundRejectedError, type CheckoutInput, type PaymentProvider, type RefundInput, type StatusResult } from "./types";

export type StripeCredentials = { secretKey: string; webhookSecret?: string };

export class StripeProvider implements PaymentProvider {
  readonly key = "STRIPE" as const;
  private readonly client: Stripe;
  constructor(private readonly creds: StripeCredentials) {
    if (!creds.secretKey) throw new PaymentError("Stripe: Secret Key fehlt");
    this.client = new Stripe(creds.secretKey);
  }

  async createCheckout(input: CheckoutInput) {
    const session = await this.client.checkout.sessions.create({
      mode: "payment",
      line_items: [{ quantity: 1, price_data: { currency: input.currency.toLowerCase(), unit_amount: input.amountCents, product_data: { name: input.description } } }],
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      customer_email: input.customerEmail,
      metadata: { reference: input.reference, ...(input.metadata ?? {}) },
      client_reference_id: input.reference.slice(0, 200),
    });
    if (!session.url) throw new PaymentError("Stripe: keine Checkout-URL erhalten");
    return { redirectUrl: session.url, providerRef: session.id };
  }

  async fetchStatus(providerRef: string): Promise<StatusResult> {
    const s = await this.client.checkout.sessions.retrieve(providerRef);
    const amount = { amountCents: s.amount_total ?? null, currency: s.currency ?? null };
    if (s.payment_status === "paid") return { status: "PAID", ...amount, details: { paymentIntent: s.payment_intent } };
    if (s.status === "expired") return { status: "FAILED", ...amount };
    return { status: "PENDING", ...amount };
  }

  async refund(input: RefundInput) {
    const intent = await this.paymentIntentOf(input);
    let r: Stripe.Refund;
    try {
      r = await this.client.refunds.create({ payment_intent: intent, amount: input.amountCents }, { idempotencyKey: input.idempotencyKey, timeout: REFUND_TIMEOUT_MS });
    } catch (e) {
      // Keine Verbindung, Fehler bei Stripe oder 409 (erster Versuch läuft noch): unklar. Alles andere ist eine klare Ablehnung.
      if (e instanceof Stripe.errors.StripeError && e.statusCode !== 409 && !(e instanceof Stripe.errors.StripeConnectionError) && !(e instanceof Stripe.errors.StripeAPIError)) throw new RefundRejectedError(`Stripe: ${e.message}`, { code: e.code });
      throw e;
    }
    if (r.status === "failed" || r.status === "canceled") throw new RefundRejectedError(`Stripe: ${r.failure_reason ?? r.status}`);
    if (r.status === "requires_action") throw new PaymentError("Stripe: Die Rückerstattung braucht eine Bestätigung im Stripe-Dashboard.");
    return { ref: r.id };
  }

  /** Vor dem eigentlichen Auftrag: Fehler hier heissen, dass sicher kein Geld bewegt wurde. */
  private async paymentIntentOf(input: RefundInput): Promise<string> {
    const stored = (input.details as { paymentIntent?: unknown } | null)?.paymentIntent;
    if (typeof stored === "string") return stored;
    try {
      const s = await this.client.checkout.sessions.retrieve(input.providerRef);
      const id = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id;
      if (id) return id;
    } catch (e) {
      throw e instanceof Stripe.errors.StripeInvalidRequestError ? new RefundRejectedError(`Stripe: ${e.message}`) : asLookupError(e);
    }
    throw new RefundRejectedError("Stripe: Zahlung nicht gefunden");
  }

  /** Webhook-Signatur prüfen und Session-ID bei erfolgreicher Zahlung zurückgeben. */
  parseWebhook(rawBody: string, signature: string): { paidSessionId: string | null; amountCents: number | null; currency: string | null } {
    if (!this.creds.webhookSecret) throw new PaymentError("Stripe: Webhook Secret nicht konfiguriert");
    const event = this.client.webhooks.constructEvent(rawBody, signature, this.creds.webhookSecret);
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const s = event.data.object as Stripe.Checkout.Session;
      return { paidSessionId: s.payment_status === "paid" ? s.id : null, amountCents: s.amount_total ?? null, currency: s.currency ?? null };
    }
    return { paidSessionId: null, amountCents: null, currency: null };
  }
}
