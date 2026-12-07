import type Stripe from 'stripe';
import { PROJECT_PACK } from './plan';
import { stripeId } from './events';

// Re-read Stripe's paid state instead of trusting redirect URLs or webhook snapshots.
// Session ID is the stable grant ID: retries and duplicate webhooks cannot add credits.
export async function paidProjectPacks(stripe: Pick<Stripe, 'checkout' | 'paymentIntents'>, customerId: string, userId: string, priceId: string) {
  const grants: { id: string; created: number; limit: number }[] = [];
  for await (const session of stripe.checkout.sessions.list({ customer: customerId, status: 'complete', limit: 100 })) {
    if (session.mode !== 'payment' || session.status !== 'complete' || session.payment_status !== 'paid' || stripeId(session.customer) !== customerId || session.client_reference_id !== userId || session.metadata?.app !== 'levelr' || session.metadata.plan !== 'project' || session.metadata.clerk_user_id !== userId || session.metadata.price_id !== priceId) continue;
    const items = await stripe.checkout.sessions.listLineItems(session.id, { limit: 2 });
    const item = items.data[0];
    if (items.has_more || items.data.length !== 1 || item.price?.id !== priceId || item.quantity !== 1 || item.amount_subtotal !== PROJECT_PACK.price * 100 || item.currency !== 'usd') continue;
    const paymentId = stripeId(session.payment_intent);
    if (!paymentId) continue;
    const payment = await stripe.paymentIntents.retrieve(paymentId, { expand: ['latest_charge'] });
    const charge = payment.latest_charge;
    if (payment.status !== 'succeeded' || stripeId(payment.customer) !== customerId || payment.currency !== 'usd' || payment.amount_received < PROJECT_PACK.price * 100 || !charge || typeof charge === 'string') continue;
    // Any refund/dispute removes the pack's remaining allowance. Existing results remain local.
    if (charge.status !== 'succeeded' || !charge.paid || !charge.captured || charge.refunded || charge.amount_refunded !== 0 || charge.disputed || stripeId(charge.customer) !== customerId || charge.currency !== 'usd') continue;
    grants.push({ id: session.id, created: session.created, limit: PROJECT_PACK.extractions });
  }
  return [...new Map(grants.map(grant => [grant.id, grant])).values()].sort((a, b) => a.created - b.created || a.id.localeCompare(b.id));
}
