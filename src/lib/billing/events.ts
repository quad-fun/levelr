import type Stripe from 'stripe';
type Id = string | { id: string } | null | undefined;
export const stripeId = (value: Id) => typeof value === 'string' ? value : value?.id ?? null;
export function invoiceSubscription(invoice: Stripe.Invoice) {
  // Old snapshot endpoints expose subscription at top level; fresh SDK reads use parent.
  const legacy = invoice as Stripe.Invoice & { subscription?: Id };
  return stripeId(invoice.parent?.subscription_details?.subscription) ?? stripeId(legacy.subscription);
}
export function isRiskEvent(type: string) { return ['charge.dispute.created','charge.refunded','radar.early_fraud_warning.created'].includes(type); }
export async function resolveEventSubscriptions(stripe: Stripe, event: Stripe.Event): Promise<string[]> {
  if (event.type.startsWith('customer.subscription.')) return [(event.data.object as Stripe.Subscription).id];
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') return [];
    const id = stripeId(session.subscription); return id ? [id] : [];
  }
  if (event.type === 'invoice.paid' || event.type === 'invoice.payment_failed') {
    const invoice = await stripe.invoices.retrieve((event.data.object as Stripe.Invoice).id);
    const id = invoiceSubscription(invoice); return id ? [id] : [];
  }
  if (!isRiskEvent(event.type)) return [];
  const object = event.data.object as unknown as { id: string; charge?: Id };
  const chargeId = event.type === 'charge.refunded' ? object.id : stripeId(object.charge);
  if (!chargeId) return [];
  const charge = await stripe.charges.retrieve(chargeId);
  const paymentIntent = stripeId(charge.payment_intent);
  if (!paymentIntent) return [];
  const payments = await stripe.invoicePayments.list({ payment: { type: 'payment_intent', payment_intent: paymentIntent }, limit: 100 });
  const subscriptions = await Promise.all(payments.data.map(async payment => {
    const invoiceId = stripeId(payment.invoice); if (!invoiceId) return null;
    return invoiceSubscription(await stripe.invoices.retrieve(invoiceId));
  }));
  return [...new Set(subscriptions.filter((id): id is string => !!id))];
}
