import { randomUUID } from 'node:crypto';
import { isProjectPurchase, projectCheckoutParameters } from '@/lib/billing/checkout';
import { authorizeRequest } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { billingEnabled, configuredPrice, customerFor, billingOrigin, billingError } from '@/lib/billing/stripe';
export async function POST(request: NextRequest) {
  const userId = await authorizeRequest(request); if (typeof userId !== 'string') return userId;
  if (!billingEnabled()) return NextResponse.json({ error: 'Paid checkout is not open yet. Try the free demo.' }, { status: 503 });
  try {
    const body = await request.json().catch(() => null);
    if (!isProjectPurchase(body)) return NextResponse.json({ error: 'Choose a Project Pack. Team and enterprise plans are available by enquiry.' }, { status: 400 });
    const { stripe, price } = await configuredPrice();
    const { customerId } = await customerFor(userId, true);
    const open = await stripe.checkout.sessions.list({ customer: customerId!, status: 'open', limit: 100 });
    const existing = open.data.find(session => session.metadata?.clerk_user_id === userId && session.metadata?.price_id === price.id && session.mode === 'payment' && session.metadata?.plan === 'project' && session.url);
    if (existing) return NextResponse.json({ url: existing.url }, { headers: { 'Cache-Control': 'no-store' } });
    const session = await stripe.checkout.sessions.create(projectCheckoutParameters({ userId, customerId: customerId!, priceId: price.id, origin: billingOrigin(), automaticTax: process.env.STRIPE_AUTOMATIC_TAX === 'true' }), { idempotencyKey: `levelr-project-checkout:${userId}:${price.id}:${randomUUID()}` });
    return NextResponse.json({ url: session.url }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return billingError(error); }
}
export const runtime = 'nodejs';
