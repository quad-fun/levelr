import { authorizeRequest } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { billingEnabled, configuredPrice, customerFor, billingOrigin, billingError } from '@/lib/billing/stripe';
export async function POST(request: NextRequest) {
  const userId = await authorizeRequest(request); if (typeof userId !== 'string') return userId;
  if (!billingEnabled()) return NextResponse.json({ error: 'Paid subscriptions are not open yet. Try the demo or join the pilot.' }, { status: 503 });
  try {
    const { stripe, price } = await configuredPrice();
    const { customerId } = await customerFor(userId, true);
    const subscriptions = await stripe.subscriptions.list({ customer: customerId!, status: 'all', price: price.id, limit: 100 });
    if (subscriptions.data.some(sub => ['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused'].includes(sub.status))) return NextResponse.json({ error: 'You already have a subscription or pending payment. Use Manage billing instead.' }, { status: 409 });
    const open = await stripe.checkout.sessions.list({ customer: customerId!, status: 'open', limit: 100 });
    const existing = open.data.find(session => session.metadata?.clerk_user_id === userId && session.metadata?.price_id === price.id && session.url);
    if (existing) return NextResponse.json({ url: existing.url }, { headers: { 'Cache-Control': 'no-store' } });
    const session = await stripe.checkout.sessions.create({
      customer: customerId!, client_reference_id: userId, line_items: [{ price: price.id, quantity: 1 }], mode: 'subscription', integration_identifier: 'levelr_starter_jcrqktva',
      success_url: `${billingOrigin()}/analyze?checkout=success`, cancel_url: `${billingOrigin()}/pricing?checkout=cancelled`,
      billing_address_collection: 'required', tax_id_collection: { enabled: true },
      customer_update: { address: 'auto', name: 'auto' },
      automatic_tax: { enabled: process.env.STRIPE_AUTOMATIC_TAX === 'true' },
      metadata: { clerk_user_id: userId, price_id: price.id, app: 'levelr' }, subscription_data: { metadata: { clerk_user_id: userId, app: 'levelr' } },
    }, { idempotencyKey: `levelr-checkout:${userId}:${price.id}:${Math.floor(Date.now() / 86400000)}` });
    return NextResponse.json({ url: session.url }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return billingError(error); }
}
export const runtime = 'nodejs';
