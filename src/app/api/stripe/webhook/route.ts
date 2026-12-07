import Stripe from 'stripe';
import { clerkClient } from '@clerk/nextjs/server';
import { stripeClient } from '@/lib/billing/stripe';
import { resolveEventSubscriptions, isRiskEvent } from '@/lib/billing/events';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get('stripe-signature');
  if (!secret) return Response.json({ error: 'Webhook is not configured' }, { status: 503 });
  if (!signature) return Response.json({ error: 'Missing signature' }, { status: 400 });
  // Read bounded raw bytes. Parsing or reserializing JSON invalidates signatures.
  const reader = request.body?.getReader(); if (!reader) return new Response(null, { status: 400 });
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 262144) { await reader.cancel(); return new Response(null, { status: 413 }); } chunks.push(value); }
  let stripe: Stripe; let event: Stripe.Event;
  try { stripe = stripeClient(); event = stripe.webhooks.constructEvent(Buffer.concat(chunks), signature, secret); }
  catch { return Response.json({ error: 'Invalid signature or webhook configuration' }, { status: 400 }); }
  try {
    // One-time grants are read from current Stripe sessions on each entitlement check.
    // There is no credit increment here for a duplicate or reordered event to replay.
    if (isRiskEvent(event.type)) console.warn(JSON.stringify({ event: 'billing_review_required', stripeEventId: event.id, type: event.type }));
    const subscriptionIds = await resolveEventSubscriptions(stripe, event);
    if (!subscriptionIds.length) return Response.json({ received: true });
    for (const subscriptionId of subscriptionIds) {
      // Fetch current Stripe state: replayed or out-of-order events cannot restore stale access.
      const sub = await stripe.subscriptions.retrieve(subscriptionId);
      const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
      const customer = await stripe.customers.retrieve(customerId);
      if (customer.deleted || customer.metadata.app !== 'levelr') return Response.json({ received: true });
      const userId = customer.metadata.clerk_user_id;
      if (!userId || sub.metadata.clerk_user_id !== userId) return Response.json({ error: 'Subscription ownership mismatch' }, { status: 400 });
      if (isRiskEvent(event.type) || event.type === 'invoice.payment_failed') {
        // Acknowledge and flag the event for operator review. No automatic refund,
        // cancellation or reinstatement is inferred from a risk notification.
        console.warn(JSON.stringify({ event: 'billing_review_required', stripeEventId: event.id, type: event.type, subscriptionId: sub.id }));
      }
      const key = sub.livemode ? 'levelrStripeCustomerLive' : 'levelrStripeCustomerTest';
      // Idempotent metadata only. Entitlements always read Stripe, never this snapshot.
      await (await clerkClient()).users.updateUserMetadata(userId, { privateMetadata: { [key]: customerId } });
    }
    return Response.json({ received: true });
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && error.status === 404) return Response.json({ received: true });
    console.error('Stripe webhook synchronization failed'); return Response.json({ error: 'Synchronization failed; retry required' }, { status: 500 });
  }
}
