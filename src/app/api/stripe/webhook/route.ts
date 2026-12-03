import Stripe from 'stripe';
import { clerkClient } from '@clerk/nextjs/server';
import { stripeClient } from '@/lib/billing/stripe';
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
  let subscriptionId: string | null = null;
  if (['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted'].includes(event.type)) subscriptionId = (event.data.object as Stripe.Subscription).id;
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data.object as Stripe.Checkout.Session;
    subscriptionId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id ?? null;
  }
  if (!subscriptionId) return Response.json({ received: true });
  try {
    // Fetch current Stripe state: replayed or out-of-order events cannot restore stale access.
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
    const customer = await stripe.customers.retrieve(customerId);
    if (customer.deleted || customer.metadata.app !== 'levelr') return Response.json({ received: true });
    const userId = customer.metadata.clerk_user_id;
    if (!userId || sub.metadata.clerk_user_id !== userId) return Response.json({ error: 'Subscription ownership mismatch' }, { status: 400 });
    const key = sub.livemode ? 'levelrStripeCustomerLive' : 'levelrStripeCustomerTest';
    // Idempotent metadata only. Entitlements always read Stripe, never this snapshot.
    await (await clerkClient()).users.updateUserMetadata(userId, { privateMetadata: { [key]: customerId } });
    return Response.json({ received: true });
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && error.status === 404) return Response.json({ received: true });
    console.error('Stripe webhook synchronization failed'); return Response.json({ error: 'Synchronization failed; retry required' }, { status: 500 });
  }
}
